# Commonplace — Full-Stack Blog Application

Commonplace is a responsive blog platform for discovering stories and managing your own writing. It pairs a mobile-friendly HTML, CSS, and JavaScript interface with a Node.js and Express API backed by MongoDB.

## Features

- Responsive home, sign-in, registration, dashboard, editor, and story detail pages.
- User registration and login with bcrypt password hashing and JWT authentication.
- Private dashboard that shows only the signed-in user's stories and profile.
- Full create, read, update, and delete support for drafts and published stories.
- Public story browsing with search and category filters.
- Owner checks for editing, deleting, and reading unpublished drafts.
- Request validation, Helmet security headers, and sign-in rate limiting.
- Render Blueprint for repeatable deployment of the web service.

## Technology

- Frontend: HTML, CSS, vanilla JavaScript
- Server: Node.js 22+, Express 5
- Database: MongoDB with Mongoose
- Authentication: JWT and bcryptjs
- Hosting configuration: Render

## Run locally

### Requirements

- Node.js 22 or later and npm
- A local MongoDB server or a MongoDB Atlas cluster

### Setup

1. Install packages with `npm install`.
2. Copy `.env.example` to `.env`.
3. Set `MONGODB_URI` to your MongoDB connection string.
4. Set `JWT_SECRET` to a private random string of at least 32 characters.
5. Start the app with `npm run dev`.
6. Visit [http://localhost:3000](http://localhost:3000).

Use `npm start` to run the production start command locally. Keep `.env` and `node_modules/` out of Git. Never commit database credentials or signing secrets.

## Deploy to Render

The included [`render.yaml`](render.yaml) configures the app as a Node web service and generates a private JWT secret. MongoDB is managed separately, so you need a MongoDB Atlas connection string before the service can start.

1. Create a MongoDB Atlas cluster and database user, then copy the app's connection string. Replace the username, password, and database name in the string with your values.
2. In Atlas Network Access, allow connections from the deployment service. Restrict this to known outbound IP addresses where available; if your hosting plan does not provide fixed outbound addresses, review Atlas's network access options before allowing broad access.
3. In Render, choose **New → Blueprint** and connect this GitHub repository. Render reads `render.yaml` and asks for `MONGODB_URI`.
4. Paste the Atlas connection string into Render's environment variable prompt. Render generates `JWT_SECRET` automatically.
5. Create the Blueprint and wait for the first deploy. Open the generated `onrender.com` URL and check `/api/health` for the database connection status.

If the Blueprint has already been created, add or update `MONGODB_URI` under the service's **Environment** settings, then redeploy. Do not put the connection string in this repository.

## API reference

All request and response bodies use JSON. Protected routes use `Authorization: Bearer <token>`.

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Report API and database connection status |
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

Passwords are hashed with bcrypt, authenticated routes verify JWTs, and story operations are scoped to their owner. The frontend stores the short-lived token in `localStorage`; for higher-security production use, consider moving authentication to secure HTTP-only cookies. Keep secrets in environment variables and configure MongoDB network access carefully.
