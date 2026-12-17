require("dotenv").config();

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const bcrypt = require("bcryptjs");
const Database = require("better-sqlite3");
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const helmet = require("helmet");
const jwt = require("jsonwebtoken");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const JWT_SECRET = process.env.JWT_SECRET;
const PUBLIC_DIR = path.join(__dirname, "public");
const DATABASE_PATH = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : path.join(__dirname, "data", "commonplace.sqlite");

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  console.error("Set JWT_SECRET to a random value of at least 32 characters in .env.");
  process.exit(1);
}

fs.mkdirSync(path.dirname(DATABASE_PATH), { recursive: true });
const db = new Database(DATABASE_PATH);
db.pragma("foreign_keys = ON");
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS blogs (
    id TEXT PRIMARY KEY,
    author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    excerpt TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('draft', 'published')),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS blogs_status_updated ON blogs(status, updated_at DESC);
  CREATE INDEX IF NOT EXISTS blogs_author_updated ON blogs(author_id, updated_at DESC);
`);

app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "1mb" }));
app.use(express.static(PUBLIC_DIR, { dotfiles: "deny", index: "index.html" }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many sign-in attempts. Please try again in a few minutes." },
});

function publicUser(row) {
  return { id: row.id, name: row.name, email: row.email };
}

function issueToken(user) {
  return jwt.sign({ sub: user.id }, JWT_SECRET, { expiresIn: "8h" });
}

function requireAuth(req, res, next) {
  const header = req.get("authorization") || "";
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "Please sign in to continue." });
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = db.prepare("SELECT id, name, email FROM users WHERE id = ?").get(payload.sub);
    if (!user) return res.status(401).json({ error: "This account is no longer available." });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: "Your session expired. Please sign in again." });
  }
}

function readBlog(row) {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    excerpt: row.excerpt,
    body: row.body,
    status: row.status,
    author: { id: row.author_id, name: row.author_name },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const authSelect = db.prepare("SELECT id, name, email, password_hash FROM users WHERE email = ?");

app.get("/api/health", (_req, res) => res.json({ status: "ok", service: "Commonplace API" }));

app.post("/api/auth/register", authLimiter, async (req, res, next) => {
  try {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body.password === "string" ? req.body.password : "";
    if (name.length < 2 || name.length > 80) return res.status(400).json({ error: "Name must be 2 to 80 characters." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return res.status(400).json({ error: "Enter a valid email address." });
    const passwordBytes = Buffer.byteLength(password, "utf8");
    if (password.length < 8 || passwordBytes > 72) return res.status(400).json({ error: "Password must be at least 8 characters and no more than 72 UTF-8 bytes." });
    if (authSelect.get(email)) return res.status(409).json({ error: "An account with this email already exists." });

    const user = { id: crypto.randomUUID(), name, email };
    const passwordHash = await bcrypt.hash(password, 12);
    db.prepare("INSERT INTO users (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(user.id, user.name, user.email, passwordHash, Date.now());
    return res.status(201).json({ user, token: issueToken(user) });
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") return res.status(409).json({ error: "An account with this email already exists." });
    next(error);
  }
});

app.post("/api/auth/login", authLimiter, async (req, res, next) => {
  try {
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body.password === "string" ? req.body.password : "";
    const row = authSelect.get(email);
    if (!row || !(await bcrypt.compare(password, row.password_hash))) {
      return res.status(401).json({ error: "Email or password is incorrect." });
    }
    const user = publicUser(row);
    return res.json({ user, token: issueToken(user) });
  } catch (error) {
    next(error);
  }
});

app.get("/api/auth/me", requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

app.get("/api/blogs", (req, res) => {
  const parsedLimit = Number.parseInt(req.query.limit, 10);
  const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 50) : 20;
  const rows = db.prepare(`
    SELECT blogs.*, users.name AS author_name FROM blogs
    JOIN users ON users.id = blogs.author_id
    WHERE blogs.status = 'published'
    ORDER BY blogs.updated_at DESC LIMIT ?
  `).all(limit);
  res.json({ blogs: rows.map(readBlog) });
});

app.get("/api/blogs/mine", requireAuth, (req, res) => {
  const rows = db.prepare(`
    SELECT blogs.*, users.name AS author_name FROM blogs
    JOIN users ON users.id = blogs.author_id
    WHERE blogs.author_id = ? ORDER BY blogs.updated_at DESC
  `).all(req.user.id);
  res.json({ blogs: rows.map(readBlog) });
});

app.post("/api/blogs", requireAuth, (req, res) => {
  const title = typeof req.body.title === "string" ? req.body.title.trim() : "";
  const category = typeof req.body.category === "string" ? req.body.category.trim() : "";
  const excerpt = typeof req.body.excerpt === "string" ? req.body.excerpt.trim() : "";
  const body = typeof req.body.body === "string" ? req.body.body.trim() : "";
  const status = req.body.status === "draft" ? "draft" : req.body.status === "published" ? "published" : "";
  if (title.length < 1 || title.length > 90) return res.status(400).json({ error: "Title must be 1 to 90 characters." });
  if (!category || category.length > 60) return res.status(400).json({ error: "Choose a story category." });
  if (excerpt.length > 180) return res.status(400).json({ error: "The introduction must be 180 characters or fewer." });
  if (body.length < 1 || body.length > 50000) return res.status(400).json({ error: "Story text must be 1 to 50,000 characters." });
  if (!status) return res.status(400).json({ error: "Choose whether to save a draft or publish." });

  const id = crypto.randomUUID();
  const now = Date.now();
  db.prepare(`INSERT INTO blogs (id, author_id, title, category, excerpt, body, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, req.user.id, title, category, excerpt, body, status, now, now);
  const row = db.prepare(`SELECT blogs.*, users.name AS author_name FROM blogs
    JOIN users ON users.id = blogs.author_id WHERE blogs.id = ?`).get(id);
  res.status(201).json({ blog: readBlog(row) });
});

app.patch("/api/blogs/:id", requireAuth, (req, res) => {
  const current = db.prepare("SELECT * FROM blogs WHERE id = ? AND author_id = ?").get(req.params.id, req.user.id);
  if (!current) return res.status(404).json({ error: "Story not found." });
  const title = typeof req.body.title === "string" ? req.body.title.trim() : current.title;
  const category = typeof req.body.category === "string" ? req.body.category.trim() : current.category;
  const excerpt = typeof req.body.excerpt === "string" ? req.body.excerpt.trim() : current.excerpt;
  const body = typeof req.body.body === "string" ? req.body.body.trim() : current.body;
  const status = req.body.status === undefined ? current.status : req.body.status;
  if (!title || title.length > 90 || !category || category.length > 60 || excerpt.length > 180 || !body || body.length > 50000 || !["draft", "published"].includes(status)) {
    return res.status(400).json({ error: "Check the story fields and try again." });
  }
  db.prepare("UPDATE blogs SET title = ?, category = ?, excerpt = ?, body = ?, status = ?, updated_at = ? WHERE id = ? AND author_id = ?")
    .run(title, category, excerpt, body, status, Date.now(), req.params.id, req.user.id);
  const row = db.prepare(`SELECT blogs.*, users.name AS author_name FROM blogs JOIN users ON users.id = blogs.author_id WHERE blogs.id = ?`).get(req.params.id);
  res.json({ blog: readBlog(row) });
});

app.delete("/api/blogs/:id", requireAuth, (req, res) => {
  const result = db.prepare("DELETE FROM blogs WHERE id = ? AND author_id = ?").run(req.params.id, req.user.id);
  if (!result.changes) return res.status(404).json({ error: "Story not found." });
  res.status(204).end();
});

app.use("/api", (_req, res) => res.status(404).json({ error: "API route not found." }));
app.use((error, _req, res, _next) => {
  console.error(error);
  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return res.status(400).json({ error: "Request body must be valid JSON." });
  }
  res.status(500).json({ error: "Something went wrong on the server." });
});

const server = app.listen(PORT, () => console.log(`Commonplace is ready at http://localhost:${PORT}`));
function shutDown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on("SIGINT", shutDown);
process.on("SIGTERM", shutDown);
