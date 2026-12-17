# Commonplace — Blog App and REST API

A responsive blog app built with HTML, CSS, and JavaScript, connected to a Node.js and Express API. The backend stores users and blog posts in SQLite.

## Features

- Register and sign in with validated email and password fields.
- Hash passwords with bcrypt; authenticated routes use 8-hour JWT bearer tokens.
- Create stories as drafts or publish them.
- View public published stories and each signed-in author's own stories.
- Delete your own stories; edit support is available through the API.
- Keep data in a local SQLite database at `data/commonplace.sqlite`.
- Serve the frontend and API from one origin.
- Add rate limits to registration and login requests.

## Run locally

Requirements: Node.js 22 or newer and npm.

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env`.
3. Replace `JWT_SECRET` in `.env` with a random value of at least 32 characters.
4. Start the development server: `npm run dev`
5. Open `http://localhost:3000`.

Use `npm start` to start the server without file watching. SQLite creates its database folder and file on first start. Keep `.env`, `data/`, and `node_modules/` out of Git.

## REST API

All request and response bodies use JSON. Authenticated routes expect `Authorization: Bearer <token>`.

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Check that the API is running |
| `POST` | `/api/auth/register` | Public | Create an account and return a token |
| `POST` | `/api/auth/login` | Public | Verify credentials and return a token |
| `GET` | `/api/auth/me` | Signed in | Return the current account |
| `GET` | `/api/blogs` | Public | List published stories (`?limit=1..50`) |
| `GET` | `/api/blogs/mine` | Signed in | List the current author's stories |
| `POST` | `/api/blogs` | Signed in | Create a draft or published story |
| `PATCH` | `/api/blogs/:id` | Owner | Update one of your stories |
| `DELETE` | `/api/blogs/:id` | Owner | Delete one of your stories |

Registration body: `{"name":"A Writer","email":"writer@example.com","password":"at-least-8-characters"}`

Login body: `{"email":"writer@example.com","password":"at-least-8-characters"}`

Create story body: `{"title":"A Small Discovery","category":"Field notes","excerpt":"A short introduction","body":"The story goes here.","status":"draft"}`. Set `status` to `published` to publish it. The frontend sends these requests directly to the API.

## Learning notes

The frontend saves its short-lived JWT in `localStorage` so the beginner app can attach it to API requests. For a public production service, use HTTPS, a managed secret, secure HTTP-only cookies, and a production database/hosting plan. This project is an educational local app and does not include password reset, email verification, or deployment.
