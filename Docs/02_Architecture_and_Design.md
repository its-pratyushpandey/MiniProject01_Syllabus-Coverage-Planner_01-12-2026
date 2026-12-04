# 02 · Architecture & Design

> **How the parts fit together:** the website sends requests to the API, and the API
> reads and saves information in MongoDB.

## System overview

```mermaid
flowchart LR
    Student[Student] --> Web[React website]
    Admin[Administrator] --> Web
    CLI[Python CLI] -->|HTTP| API[Express API]
    Web -->|/api requests| API
    API --> DB[(MongoDB)]
    API --> Files[Uploaded files]
    API -. optional .-> AI[Groq / Gemini]
    Web -. optional .-> Vapi[Vapi voice]
    API -. optional .-> Stripe[Stripe payments]
```

AI, voice, and payments are optional. The main study features do not need them.

## What each part does

| Part | In simple terms | Folder |
|---|---|---|
| Website | Shows pages and lets people use the app | `client/src/` |
| API | Receives requests, checks them, and runs app actions | `server/src/routes/` |
| Helper code | Reads documents and works out study plans | `server/src/services/` |
| Database models | Describe what information is saved | `server/src/models/` |
| File storage | Holds uploaded papers and study documents | `UPLOAD_DIR` |
| Command-line app | Sends requests to the same API as the website | `app.py`, `cli/` |

## Useful code locations

### Website

- `App.tsx` sets up pages and checks who can open them.
- `components/` contains shared page layout and controls.
- `lib/` connects the website to the API and keeps track of sign-in state.
- `pages/` contains the dashboard, syllabus workspace, study tools, and admin screens.

### API

- `app.js` and `server.js` start and configure the API.
- `routes/` contains the endpoints for accounts, syllabi, documents, AI tools, admins,
  and payments.
- `middleware/auth.js` checks sign-in, user role, and database readiness.
- `services/` contains document, AI, and study-planning logic.

### Python command-line app

```text
app.py → cli/service.py → cli/dao.py → API
```

The command-line app turns commands into API requests and prints the results as JSON.

## What happens when someone makes a request?

1. The API checks the request and applies basic security and rate limits.
2. It checks that MongoDB is available.
3. It checks who is signed in and whether they have access.
4. It checks that the submitted information is valid.
5. It runs the requested action and reads or saves data.
6. It sends back a result or a clear error message.

## Sign-in and privacy

After sign-in, the API sends a secure session cookie that browser JavaScript cannot
read. Protected requests use this cookie. Student data requests are limited to the
signed-in student's account; administrator pages require an admin account.

## Uploads and study plans

Uploaded files are checked and saved separately from MongoDB. The app extracts text and
may suggest topics or question matches. Students can review those suggestions before
confirming paper mappings.

The rule-based planner works without AI. It looks at topic priority, progress, quiz
results, and mapped past-paper questions. The optional AI planner also checks that its
tasks use valid topics and fit the exam date and daily study time.

## Security and health checks

- Passwords are stored as secure hashes, not plain text.
- Requests are checked before they change data.
- Uploaded file types and sizes are checked.
- AI requests have time limits and are checked before results are used.
- `GET /api/health` shows whether the API is running.
- `GET /api/health/ready` shows whether MongoDB is ready.

## Running in production

By default, uploaded files are stored on the API server. Production deployments need
private storage that keeps files after a restart. If you run multiple API servers, they
must share the same upload storage. This project does not include a background job
system.

## Current gaps

- The CLI lists a `predict` command, but the service does not yet support it.
- Stripe checkout is available, but automatic subscription updates through webhooks are
  not implemented.
- Vapi's public key and assistant ID are website settings; keep AI and payment secret
  keys on the server.
