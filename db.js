const fs = require("node:fs");
const path = require("node:path");
const Database = require("better-sqlite3");

const databasePath = path.resolve(process.env.DATABASE_PATH || path.join(__dirname, "data", "commonplace.sqlite"));
fs.mkdirSync(path.dirname(databasePath), { recursive: true });

const db = new Database(databasePath);
db.pragma("foreign_keys = ON");
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 80),
    email TEXT NOT NULL COLLATE NOCASE UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS blogs (
    id TEXT PRIMARY KEY,
    author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 90),
    category TEXT NOT NULL CHECK (length(category) BETWEEN 1 AND 60),
    excerpt TEXT NOT NULL DEFAULT '' CHECK (length(excerpt) <= 180),
    body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 50000),
    status TEXT NOT NULL CHECK (status IN ('draft', 'published')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS blogs_public_updated ON blogs(status, updated_at DESC);
  CREATE INDEX IF NOT EXISTS blogs_owner_updated ON blogs(author_id, updated_at DESC);
`);

module.exports = db;
