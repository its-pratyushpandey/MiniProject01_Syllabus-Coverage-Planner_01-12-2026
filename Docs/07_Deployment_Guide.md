# 07 · Deployment Guide

> **Get the app running locally, then prepare it safely for hosting.**

## What you need

- Node.js 20.19 or newer and npm
- MongoDB, either on your computer or hosted
- Python 3 only if you plan to use the command-line app
- Provider accounts only for optional AI, voice, or payment features

## Run the app locally

From the project folder:

```sh
cp .env.example .env
npm install
npm run dev
```

Open `.env` and set `MONGODB_URI` and a long, unique `JWT_SECRET`. This command starts
the website and API. By default, the website uses port `5173` and the API uses port
`4000`.

To change client settings or enable Vapi, create `client/.env`:

```sh
cp client/.env.example client/.env
```

## Important settings

### Server settings (`.env`)

| Setting | What it does |
|---|---|
| `MONGODB_URI` | Connects the app to MongoDB |
| `JWT_SECRET` | Protects signed-in sessions; required in production |
| `CLIENT_URL` | Website address allowed to call the API |
| `PORT` | API port; defaults to `4000` |
| `UPLOAD_DIR` | Folder or storage location for uploaded files |
| `MAX_UPLOAD_MB` | Maximum file size; defaults to `15` MB |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Create the admin account at startup |
| `ADMIN_BOOTSTRAP_ENABLED` | Allow one-time local admin setup; never enable in production |
| `GROQ_API_KEY`, `GEMINI_API_KEY` | Turn on AI features |
| `GROQ_MODEL`, `GEMINI_MODEL` | Choose AI models |
| `AI_PRIMARY_PROVIDER`, `AI_FALLBACK_PROVIDER` | Choose which AI provider to try first |
| `STRIPE_SECRET_KEY` | Turn on Stripe checkout |
| `STRIPE_PRO_PRICE_ID` | Use an existing Stripe price |
| `SEED_EMAIL`, `SEED_PASSWORD` | Sign-in details for optional sample data |
| `ENV_FILE` | Use a different environment file |

### Website settings (`client/.env`)

| Setting | What it does |
|---|---|
| `VITE_API_BASE_URL` | API path used by the website; usually `/api` |
| `API_PROXY_TARGET` | API address used by the local development proxy |
| `VITE_VAPI_PUBLIC_KEY` | Public key for voice features |
| `VITE_VAPI_ASSISTANT_ID` | Vapi assistant to use |

Only settings beginning with `VITE_` are included in the website. Never put server
passwords or secret API keys in `client/.env`.

## Run checks

```sh
npm test
npm run build
npm --workspace client run lint
```

Optional sample data:

```sh
npm run seed
```

Set `MONGODB_URI`, `SEED_EMAIL`, and `SEED_PASSWORD` first. To see CLI commands, run
`python3 app.py --help`.

## Before going live

- Set `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, and `CLIENT_URL`.
- Set `CLIENT_URL` to the website address only, such as `https://example.com`.
- Use HTTPS and keep database and provider keys in your host's private settings.
- Create the admin account with private `ADMIN_EMAIL` and `ADMIN_PASSWORD` settings.
- Keep `ADMIN_BOOTSTRAP_ENABLED` off in production.
- Use private, persistent storage for uploads and back it up separately from MongoDB.
- Test sign-in, uploads, file deletion, and database readiness before using real student
  data.
- Use a separate database and test credentials for public demos.

## Hosting the website on Vercel

The project includes a Vercel proxy for API requests. Keep
`VITE_API_BASE_URL=/api` so the website can send its session cookie through the proxy.
The API still needs its own host, MongoDB connection, and persistent upload storage.

## Quick troubleshooting

| Problem | What to check |
|---|---|
| API says the database is not ready | Check `MONGODB_URI` and the MongoDB connection |
| Website cannot call the API | Check `CLIENT_URL` and the API proxy settings |
| Upload does not work | Check file type, file size, and `UPLOAD_DIR` write access |
| AI tool fails | Check provider key, model name, quota, and network access |

`GET /api/health` checks the API. `GET /api/health/ready` returns success only when
MongoDB is connected.

> **Admin safety:** Never publish an admin password or reuse production credentials.
> If you enable local admin setup, turn it off immediately after creating the account.
