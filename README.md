# Commonplace — MongoDB Blog App

A responsive blog app built with HTML, CSS, and JavaScript, connected to a Node.js, Express, and Mongoose REST API. User accounts and blog posts are stored in MongoDB.

## Features

- Create accounts and sign in with validated credentials.
- Hash passwords with bcrypt; never return password hashes from the API.
- Protect account and blog-management routes with 8-hour JWT bearer tokens.
- Show the signed-in writer's name and email on the private dashboard; signing out clears the local session.
- Load dashboard data only through authenticated, owner-scoped API routes.
- Create, update, and delete your own drafts and published stories.
- Edit or delete stories from the dashboard; edits preserve draft or published status.
- Search published stories by title, category, introduction, or story text.
- Filter the home page by the categories present in published stories.
- Retrieve every published blog from MongoDB and show it on the home page.
- Open an individual blog on its own detail page.
- Hide drafts from public lists and detail pages; only the owner can open a draft.
- Rate limit registration and login requests.

## Run locally

Requirements: Node.js 22 or newer, npm, and MongoDB running locally or a MongoDB Atlas database.

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env`.
3. Set `MONGODB_URI` to your local MongoDB URL or the connection string from your Atlas cluster.
4. Replace `JWT_SECRET` with a random value of at least 32 characters.
5. Start the server: `npm run dev`
6. Open `http://localhost:3000`.

Use `npm start` to run without file watching. Keep `.env` and `node_modules/` out of Git. Never commit the real MongoDB URI or JWT secret.

## REST API

All request and response bodies use JSON. Authenticated routes expect `Authorization: Bearer <token>`.

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Check API and MongoDB connection status |
| `POST` | `/api/auth/register` | Public | Create a hashed-password account and return a token |
| `POST` | `/api/auth/login` | Public | Verify credentials and return a token |
| `GET` | `/api/auth/me` | Signed in | Return the current account |
| `GET` | `/api/blogs` | Public | Retrieve all published blogs; optional `?limit=1..100` |
| `GET` | `/api/blogs/:id` | Public/owner | Retrieve a published blog or your own draft |
| `GET` | `/api/blogs/mine` | Signed in | Retrieve your drafts and published blogs |
| `POST` | `/api/blogs` | Signed in | Create a draft or published blog |
| `PATCH` | `/api/blogs/:id` | Owner | Update your blog |
| `DELETE` | `/api/blogs/:id` | Owner | Delete your blog |

Registration body: `{"name":"A Writer","email":"writer@example.com","password":"at-least-8-characters"}`

Login body: `{"email":"writer@example.com","password":"at-least-8-characters"}`

Create blog body: `{"title":"A Small Discovery","category":"Field notes","excerpt":"A short introduction","body":"The story goes here.","status":"published"}`. Use `draft` to save privately. The frontend already sends these requests and renders the MongoDB results.

## Security notes

This is a learning project. Passwords are hashed with bcrypt and protected routes check JWTs and blog ownership. The frontend stores its short-lived token in `localStorage`; a production service should use HTTPS and secure HTTP-only cookies. Keep database credentials in environment variables and set appropriate network access rules in MongoDB Atlas.
