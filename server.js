require("dotenv").config();

const path = require("node:path");
const bcrypt = require("bcryptjs");
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const helmet = require("helmet");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const Blog = require("./models/Blog");
const User = require("./models/User");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const JWT_SECRET = process.env.JWT_SECRET;
const MONGODB_URI = process.env.MONGODB_URI;
const PUBLIC_DIR = path.join(__dirname, "public");

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  console.error("Set JWT_SECRET to a random value of at least 32 characters in .env.");
  process.exit(1);
}
if (!MONGODB_URI) {
  console.error("Set MONGODB_URI in .env to your MongoDB connection string.");
  process.exit(1);
}

mongoose.set("strictQuery", true);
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
  return { id: String(user._id), name: user.name, email: user.email };
}

function issueToken(user) {
  return jwt.sign({ sub: String(user._id) }, JWT_SECRET, { expiresIn: "8h" });
}

function serializeBlog(blog) {
  return {
    id: String(blog._id),
    title: blog.title,
    category: blog.category,
    excerpt: blog.excerpt,
    body: blog.body,
    status: blog.status,
    author: blog.author ? { id: String(blog.author._id), name: blog.author.name } : undefined,
    createdAt: blog.createdAt,
    updatedAt: blog.updatedAt,
  };
}

function readBearerToken(req) {
  const [scheme, token] = (req.get("authorization") || "").split(" ");
  if (scheme !== "Bearer" || !token) return null;
  try { return jwt.verify(token, JWT_SECRET); } catch { return null; }
}

async function requireAuth(req, res, next) {
  const payload = readBearerToken(req);
  if (!payload?.sub || !mongoose.isValidObjectId(payload.sub)) {
    return res.status(401).json({ error: "Please sign in to continue." });
  }
  try {
    const user = await User.findById(payload.sub).select("name email").lean();
    if (!user) return res.status(401).json({ error: "This account is no longer available." });
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

async function optionalAuth(req, _res, next) {
  const payload = readBearerToken(req);
  if (payload?.sub && mongoose.isValidObjectId(payload.sub)) {
    try { req.user = await User.findById(payload.sub).select("name email").lean(); }
    catch (error) { return next(error); }
  }
  next();
}

app.get("/api/health", (_req, res) => res.json({
  status: mongoose.connection.readyState === 1 ? "ok" : "disconnected",
  service: "Commonplace API",
  database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
}));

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
    const user = await User.create({ name, email, passwordHash });
    const safeUser = publicUser(user);
    return res.status(201).json({ user: safeUser, token: issueToken(user) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: "An account with this email already exists." });
    if (error.name === "ValidationError") return res.status(400).json({ error: "Check your account details and try again." });
    next(error);
  }
});

app.post("/api/auth/login", authLimiter, async (req, res, next) => {
  try {
    const input = req.body || {};
    const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
    const password = typeof input.password === "string" ? input.password : "";
    const user = await User.findOne({ email }).select("+passwordHash");
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ error: "Email or password is incorrect." });
    }
    return res.json({ user: publicUser(user), token: issueToken(user) });
  } catch (error) {
    next(error);
  }
});

app.get("/api/auth/me", requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

// This list only returns published posts. With no limit parameter, it returns all of them.
app.get("/api/blogs", async (req, res, next) => {
  try {
    const query = Blog.find({ status: "published" }).sort({ updatedAt: -1 }).populate("author", "name");
    if (req.query.limit !== undefined) {
      const parsedLimit = Number.parseInt(req.query.limit, 10);
      if (!Number.isInteger(parsedLimit) || parsedLimit < 1) return res.status(400).json({ error: "Limit must be a positive number." });
      query.limit(Math.min(parsedLimit, 100));
    }
    const blogs = await query.lean();
    res.json({ blogs: blogs.map(serializeBlog) });
  } catch (error) { next(error); }
});

app.get("/api/blogs/mine", requireAuth, async (req, res, next) => {
  try {
    const blogs = await Blog.find({ author: req.user._id }).sort({ updatedAt: -1 }).populate("author", "name").lean();
    res.json({ blogs: blogs.map(serializeBlog) });
  } catch (error) { next(error); }
});

// Keep this after /mine so the word "mine" is not treated as a blog id.
app.get("/api/blogs/:id", optionalAuth, async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: "Story not found." });
  try {
    const blog = await Blog.findById(req.params.id).populate("author", "name").lean();
    if (!blog || (blog.status !== "published" && String(blog.author?._id) !== String(req.user?._id))) {
      return res.status(404).json({ error: "Story not found." });
    }
    res.json({ blog: serializeBlog(blog) });
  } catch (error) { next(error); }
});

app.post("/api/blogs", requireAuth, async (req, res, next) => {
  try {
    const input = req.body || {};
    const title = typeof input.title === "string" ? input.title.trim() : "";
    const category = typeof input.category === "string" ? input.category.trim() : "";
    const excerpt = typeof input.excerpt === "string" ? input.excerpt.trim() : "";
    const body = typeof input.body === "string" ? input.body.trim() : "";
    const status = ["draft", "published"].includes(input.status) ? input.status : "";
    if (!title || title.length > 90) return res.status(400).json({ error: "Title must be 1 to 90 characters." });
    if (!category || category.length > 60) return res.status(400).json({ error: "Choose a story category." });
    if (excerpt.length > 180) return res.status(400).json({ error: "The introduction must be 180 characters or fewer." });
    if (!body || body.length > 50000) return res.status(400).json({ error: "Story text must be 1 to 50,000 characters." });
    if (!status) return res.status(400).json({ error: "Choose whether to save a draft or publish." });

    const blog = await Blog.create({ author: req.user._id, title, category, excerpt, body, status });
    await blog.populate("author", "name");
    res.status(201).json({ blog: serializeBlog(blog) });
  } catch (error) {
    if (error.name === "ValidationError") return res.status(400).json({ error: "Check the story fields and try again." });
    next(error);
  }
});

app.patch("/api/blogs/:id", requireAuth, async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: "Story not found." });
  try {
    const input = req.body || {};
    const blog = await Blog.findOne({ _id: req.params.id, author: req.user._id });
    if (!blog) return res.status(404).json({ error: "Story not found." });
    for (const field of ["title", "category", "excerpt", "body", "status"]) {
      if (Object.hasOwn(input, field)) blog[field] = input[field];
    }
    await blog.save();
    await blog.populate("author", "name");
    res.json({ blog: serializeBlog(blog) });
  } catch (error) {
    if (error.name === "ValidationError") return res.status(400).json({ error: "Check the story fields and try again." });
    next(error);
  }
});

app.delete("/api/blogs/:id", requireAuth, async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: "Story not found." });
  try {
    const blog = await Blog.findOneAndDelete({ _id: req.params.id, author: req.user._id });
    if (!blog) return res.status(404).json({ error: "Story not found." });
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

async function start() {
  try {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
    console.log("Connected to MongoDB.");
    app.listen(PORT, () => console.log(`Commonplace is ready at http://localhost:${PORT}`));
  } catch (error) {
    console.error(`Could not connect to MongoDB: ${error.message}`);
    process.exitCode = 1;
  }
}

mongoose.connection.on("error", (error) => console.error(`MongoDB connection error: ${error.message}`));
start();
