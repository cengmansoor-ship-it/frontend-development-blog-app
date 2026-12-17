require("dotenv").config();

const crypto = require("node:crypto");
const path = require("node:path");
const bcrypt = require("bcryptjs");
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const helmet = require("helmet");
const jwt = require("jsonwebtoken");
const db = require("./db");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const JWT_SECRET = process.env.JWT_SECRET;
const PUBLIC_DIR = path.join(__dirname, "public");

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  console.error("Set JWT_SECRET to a random value of at least 32 characters in .env.");
  process.exit(1);
}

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

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email };
}

function issueToken(user) {
  return jwt.sign({ sub: user.id }, JWT_SECRET, { expiresIn: "8h" });
}

function serializeBlog(blog) {
  return {
    id: blog.id,
    title: blog.title,
    category: blog.category,
    excerpt: blog.excerpt,
    body: blog.body,
    status: blog.status,
    author: blog.author_id ? { id: blog.author_id, name: blog.author_name } : undefined,
    createdAt: blog.created_at,
    updatedAt: blog.updated_at,
  };
}

const blogSelect = `
  SELECT b.*, u.id AS author_id, u.name AS author_name
  FROM blogs b JOIN users u ON u.id = b.author_id
`;

function readBearerToken(req) {
  const [scheme, token] = (req.get("authorization") || "").split(" ");
  if (scheme !== "Bearer" || !token) return null;
  try { return jwt.verify(token, JWT_SECRET); } catch { return null; }
}

function requireAuth(req, res, next) {
  const payload = readBearerToken(req);
  if (!payload?.sub || typeof payload.sub !== "string") {
    return res.status(401).json({ error: "Please sign in to continue." });
  }
  const user = db.prepare("SELECT id, name, email FROM users WHERE id = ?").get(payload.sub);
  if (!user) return res.status(401).json({ error: "This account is no longer available." });
  req.user = user;
  next();
}

function optionalAuth(req, _res, next) {
  const payload = readBearerToken(req);
  if (payload?.sub && typeof payload.sub === "string") {
    req.user = db.prepare("SELECT id, name, email FROM users WHERE id = ?").get(payload.sub);
  }
  next();
}

function validateBlog({ title, category, excerpt, body, status }) {
  if (typeof title !== "string" || !title.trim() || title.trim().length > 90) return "Title must be 1 to 90 characters.";
  if (typeof category !== "string" || !category.trim() || category.trim().length > 60) return "Choose a story category.";
  if (typeof excerpt !== "string" || excerpt.trim().length > 180) return "The introduction must be 180 characters or fewer.";
  if (typeof body !== "string" || !body.trim() || body.trim().length > 50000) return "Story text must be 1 to 50,000 characters.";
  if (!["draft", "published"].includes(status)) return "Choose whether to save a draft or publish.";
  return null;
}

app.get("/api/health", (_req, res) => {
  db.prepare("SELECT 1").get();
  res.json({ status: "ok", service: "Commonplace API", database: "connected", engine: "SQLite" });
});

app.post("/api/auth/register", authLimiter, async (req, res, next) => {
  try {
    const input = req.body || {};
    const name = typeof input.name === "string" ? input.name.trim() : "";
    const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
    const password = typeof input.password === "string" ? input.password : "";
    if (name.length < 2 || name.length > 80) return res.status(400).json({ error: "Name must be 2 to 80 characters." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return res.status(400).json({ error: "Enter a valid email address." });
    const passwordBytes = Buffer.byteLength(password, "utf8");
    if (password.length < 8 || passwordBytes > 72) return res.status(400).json({ error: "Password must be at least 8 characters and no more than 72 UTF-8 bytes." });

    const passwordHash = await bcrypt.hash(password, 12);
    const user = { id: crypto.randomUUID(), name, email };
    const now = new Date().toISOString();
    try {
      db.prepare("INSERT INTO users (id, name, email, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
        .run(user.id, user.name, user.email, passwordHash, now, now);
    } catch (error) {
      if (error.code === "SQLITE_CONSTRAINT_UNIQUE") return res.status(409).json({ error: "An account with this email already exists." });
      throw error;
    }
    return res.status(201).json({ user: publicUser(user), token: issueToken(user) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/auth/login", authLimiter, async (req, res, next) => {
  try {
    const input = req.body || {};
    const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
    const password = typeof input.password === "string" ? input.password : "";
    const user = db.prepare("SELECT id, name, email, password_hash FROM users WHERE email = ?").get(email);
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: "Email or password is incorrect." });
    }
    return res.json({ user: publicUser(user), token: issueToken(user) });
  } catch (error) {
    next(error);
  }
});

app.get("/api/auth/me", requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

app.get("/api/blogs", (req, res, next) => {
  try {
    let blogs;
    if (req.query.limit !== undefined) {
      const parsedLimit = Number.parseInt(req.query.limit, 10);
      if (!Number.isInteger(parsedLimit) || parsedLimit < 1) return res.status(400).json({ error: "Limit must be a positive number." });
      blogs = db.prepare(`${blogSelect} WHERE b.status = 'published' ORDER BY b.updated_at DESC LIMIT ?`).all(Math.min(parsedLimit, 100));
    } else {
      blogs = db.prepare(`${blogSelect} WHERE b.status = 'published' ORDER BY b.updated_at DESC`).all();
    }
    res.json({ blogs: blogs.map(serializeBlog) });
  } catch (error) { next(error); }
});

app.get("/api/blogs/mine", requireAuth, (req, res, next) => {
  try {
    const blogs = db.prepare(`${blogSelect} WHERE b.author_id = ? ORDER BY b.updated_at DESC`).all(req.user.id);
    res.json({ blogs: blogs.map(serializeBlog) });
  } catch (error) { next(error); }
});

app.get("/api/blogs/:id", optionalAuth, (req, res, next) => {
  try {
    const blog = db.prepare(`${blogSelect} WHERE b.id = ?`).get(req.params.id);
    if (!blog || (blog.status !== "published" && blog.author_id !== req.user?.id)) {
      return res.status(404).json({ error: "Story not found." });
    }
    res.json({ blog: serializeBlog(blog) });
  } catch (error) { next(error); }
});

app.post("/api/blogs", requireAuth, (req, res, next) => {
  try {
    const input = req.body || {};
    const blog = {
      id: crypto.randomUUID(),
      authorId: req.user.id,
      title: typeof input.title === "string" ? input.title.trim() : "",
      category: typeof input.category === "string" ? input.category.trim() : "",
      excerpt: typeof input.excerpt === "string" ? input.excerpt.trim() : "",
      body: typeof input.body === "string" ? input.body.trim() : "",
      status: input.status,
    };
    const validationError = validateBlog(blog);
    if (validationError) return res.status(400).json({ error: validationError });
    const now = new Date().toISOString();
    db.prepare(`INSERT INTO blogs (id, author_id, title, category, excerpt, body, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(blog.id, blog.authorId, blog.title, blog.category, blog.excerpt, blog.body, blog.status, now, now);
    const saved = db.prepare(`${blogSelect} WHERE b.id = ?`).get(blog.id);
    res.status(201).json({ blog: serializeBlog(saved) });
  } catch (error) { next(error); }
});

app.patch("/api/blogs/:id", requireAuth, (req, res, next) => {
  try {
    const current = db.prepare(`${blogSelect} WHERE b.id = ? AND b.author_id = ?`).get(req.params.id, req.user.id);
    if (!current) return res.status(404).json({ error: "Story not found." });
    const input = req.body || {};
    const blog = {
      title: Object.hasOwn(input, "title") ? (typeof input.title === "string" ? input.title.trim() : input.title) : current.title,
      category: Object.hasOwn(input, "category") ? (typeof input.category === "string" ? input.category.trim() : input.category) : current.category,
      excerpt: Object.hasOwn(input, "excerpt") ? (typeof input.excerpt === "string" ? input.excerpt.trim() : input.excerpt) : current.excerpt,
      body: Object.hasOwn(input, "body") ? (typeof input.body === "string" ? input.body.trim() : input.body) : current.body,
      status: Object.hasOwn(input, "status") ? input.status : current.status,
    };
    const validationError = validateBlog(blog);
    if (validationError) return res.status(400).json({ error: validationError });
    db.prepare(`UPDATE blogs SET title = ?, category = ?, excerpt = ?, body = ?, status = ?, updated_at = ?
      WHERE id = ? AND author_id = ?`)
      .run(blog.title, blog.category, blog.excerpt, blog.body, blog.status, new Date().toISOString(), req.params.id, req.user.id);
    const saved = db.prepare(`${blogSelect} WHERE b.id = ?`).get(req.params.id);
    res.json({ blog: serializeBlog(saved) });
  } catch (error) { next(error); }
});

app.delete("/api/blogs/:id", requireAuth, (req, res, next) => {
  try {
    const result = db.prepare("DELETE FROM blogs WHERE id = ? AND author_id = ?").run(req.params.id, req.user.id);
    if (!result.changes) return res.status(404).json({ error: "Story not found." });
    res.status(204).end();
  } catch (error) { next(error); }
});

app.use("/api", (_req, res) => res.status(404).json({ error: "API route not found." }));
app.use((error, _req, res, _next) => {
  console.error(error);
  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return res.status(400).json({ error: "Request body must be valid JSON." });
  }
  res.status(500).json({ error: "Something went wrong on the server." });
});

app.listen(PORT, () => console.log(`Commonplace is ready at http://localhost:${PORT}`));
