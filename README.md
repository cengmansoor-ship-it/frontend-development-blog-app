# Commonplace — Full-Stack Blog Application

Commonplace is a responsive blog platform for discovering stories and managing your own writing. It combines a mobile-friendly HTML, CSS, and JavaScript interface with a Node.js and Express API backed by SQLite.

## Features

- Responsive home, sign-in, registration, dashboard, editor, and story detail pages.
- User registration and login with bcrypt password hashing and JWT authentication.
- A private dashboard showing only the signed-in user's profile and stories.
- Full create, read, update, and delete support for drafts and published stories.
- Public story browsing with search and category filters.
- Owner checks for editing, deleting, and reading unpublished drafts.
- Request validation, Helmet security headers, and sign-in rate limiting.
- SQLite stores users and blog posts in a local database file.
- Render Blueprint for repeatable deployment of the web service.

## Technology

- Frontend: HTML, CSS, vanilla JavaScript
- Server: Node.js 22+, Express 5
- Database: SQLite with better-sqlite3
- Authentication: JWT and bcryptjs
- Hosting configuration: Render

## Run locally

### Requirements

- Node.js 22 or later and npm

### Setup

1. Install packages with `npm install`.
2. Copy `.env.example` to `.env`.
3. Set `DATABASE_PATH` to the SQLite file location, or keep `./data/commonplace.sqlite`.
4. Set `JWT_SECRET` to a private random string of at least 32 characters.
5. Start the app with `npm run dev`.
6. Visit [http://localhost:3000](http://localhost:3000).

The database and its parent folder are created automatically. Use `npm start` to run the production start command. Keep `.env`, `node_modules/`, and SQLite database files out of Git. Never commit signing secrets.

## Deploy to Render

The included [`render.yaml`](render.yaml) configures the app as a free Node web service. SQLite is a local file database, so it does not need a MongoDB connection URI. The app creates `./data/commonplace.sqlite` on first start, and Render generates `JWT_SECRET` automatically.

1. In Render, choose **New → Blueprint** and connect this GitHub repository, or enter its public URL.
2. Choose the `main` branch and keep the Blueprint path as `render.yaml`.
3. Create the Blueprint and wait for the service deploy.
4. Open the generated `onrender.com` URL. Check `/api/health`; a successful response includes `"database":"connected"` and `"engine":"SQLite"`.

**Data persistence:** Render's free web services use an ephemeral filesystem. SQLite data is lost when the service restarts, spins down, or redeploys. For persistent production data on Render, use a paid service with a persistent disk mounted at `/var/data`, and set `DATABASE_PATH=/var/data/commonplace.sqlite`. See [Render's free instance limits](https://render.com/docs/free) and [persistent disk setup](https://render.com/docs/disks).

## API reference

All request and response bodies use JSON. Protected routes use `Authorization: Bearer <token>`.

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Report API and SQLite connection status |
| `POST` | `/api/auth/register` | Public | Create an account and return a token |
| `POST` | `/api/auth/login` | Public | Sign in and return a token |
| `GET` | `/api/auth/me` | Signed in | Get the current user's profile |
| `GET` | `/api/blogs` | Public | List published stories; optional `?limit=1..100` |
| `GET` | `/api/blogs/:id` | Public/owner | Read a published story or your own draft |
| `GET` | `/api/blogs/mine` | Signed in | List the current user's stories |
| `POST` | `/api/blogs` | Signed in | Create a draft or published story |
| `PATCH` | `/api/blogs/:id` | Owner | Update a story |
| `DELETE` | `/api/blogs/:id` | Owner | Delete a story |

Registration body: `{"name":"A Writer","email":"writer@example.com","password":"at-least-8-characters"}`

Login body: `{"email":"writer@example.com","password":"at-least-8-characters"}`

Story body: `{"title":"A Small Discovery","category":"Field notes","excerpt":"A short introduction","body":"The story goes here.","status":"published"}`. Set `status` to `draft` to keep a story private.

## Security

Passwords are hashed with bcrypt, authenticated routes verify JWTs, and story operations are scoped to their owner. The frontend stores the short-lived token in `localStorage`; for higher-security production use, consider moving authentication to secure HTTP-only cookies. Keep the JWT secret outside Git and protect the SQLite file with appropriate filesystem access.
