# Syllabus Study

### Make every study hour count.

Plan your syllabus, track your progress, and prepare for exams in one calm, focused workspace.

---

## ✨ What you can do

- Organize syllabi, topics, study plans, and progress.
- Upload past papers and study documents; review extracted questions and topic matches.
- Find important topics, build revision plans, and try practice quizzes.
- Use an AI tutor and spoken viva when provider credentials are configured.
- Manage categories, institutions, and cohort insights with an admin account.

## 🧰 Built with

React · TypeScript · Vite · Tailwind CSS · Express · MongoDB

## 📚 Project documentation

The project documentation lives in [`Docs/`](./Docs/), starting with the
[documentation index](./Docs/00_Syllabus_Coverage_Index.md). It covers the product,
architecture, database, features, API, and deployment.

## 🚀 Run it locally

**You’ll need:** Node.js 20.19+, npm, and MongoDB.

1. From this folder, create your local environment file:

   ```sh
   cp .env.example .env
   ```

2. In `.env`, set `MONGODB_URI` and a long, unique `JWT_SECRET`.
3. Install dependencies and start the app:

   ```sh
   npm install
   npm run dev
   ```

Open the web address printed by Vite. The API runs on `http://localhost:4000`.

AI features are optional. Add a Groq or Gemini key to the server `.env` to enable them. Spoken viva also needs a Vapi public key and assistant ID in `client/.env`.

## 🔐 Admin access

Admin access works in two safe ways:

- **Local testing:** set `ADMIN_BOOTSTRAP_ENABLED=true` in `.env`, restart the API, then choose Admin and create the first admin account. Turn the setting off afterward. This setup is disabled in production.
- **Deployment:** set the following **in your hosting provider’s private environment settings**. The server creates this admin account if it does not already exist:

```dotenv
ADMIN_EMAIL=your-demo-admin@example.com
ADMIN_PASSWORD=replace-with-a-strong-unique-password
```

Restart the API, then sign in using the Admin option. For a public demo, use a separate demo deployment and database with no real student data. **Never publish an admin password or reuse production credentials.** Share demo access privately and rotate it regularly.

## ✅ Check the app

```sh
npm test
npm run build
npm --workspace client run lint
```

For deployment health checks, use `GET /api/health/ready`; it returns `503` until MongoDB is connected.

## ☁️ Before deploying

- Set `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, and `CLIENT_URL` in the server environment. `CLIENT_URL` should be the frontend origin only (scheme + host, no path); multiple origins may be comma-separated.
- Keep admin and AI provider credentials private; do not commit `.env` files.
- Use HTTPS and configure private, durable storage for uploaded documents (`UPLOAD_DIR`).
- For Vercel, keep `VITE_API_BASE_URL=/api` and proxy API requests to the server so session cookies remain same-origin. The included `client/vercel.json` configures this proxy.

See [.env.example](./.env.example) for available server settings. The web client and API can be deployed separately; configure the client build and server start commands for your hosting provider.
