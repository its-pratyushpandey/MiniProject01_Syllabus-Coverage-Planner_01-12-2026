# 01 · Project Overview

> **Make every study hour count.**

Syllabus Coverage Planner helps students organize subjects, keep track of topics, and
prepare for exams in one place.

## Why use it?

Study materials, deadlines, and progress can be hard to manage when they are spread across
different tools. This app brings them together and helps students decide what to study
next using their progress and past-paper questions.

## Who is it for?

| User | What they can do |
|---|---|
| **Student** | Manage syllabi, study topics, upload papers, and track progress |
| **Administrator** | Manage institutions and categories and review summary data |

## Main features

- Create a workspace for each subject and exam.
- Add topics and update how much of each topic is complete.
- Upload study documents and past papers.
- Review questions and suggested topic matches.
- Build study plans, take practice exams, and view progress reports.
- Use optional AI study tools when a provider is configured.

See [Features](./04_Features.md) for the full list and [AI Features](./05_AI_Features.md)
to learn which tools need provider credentials.

## Built with

| Part | Technology |
|---|---|
| Website | React, TypeScript, Vite |
| API | Node.js, Express |
| Database | MongoDB |
| Command-line app | Python |
| Document reading | PDF tools, Mammoth, and Tesseract OCR |

## Before you start

You need Node.js 20.19 or newer, npm, and a running MongoDB database. AI, voice, and
payment tools are optional.

## Run locally

1. Copy the example environment file:

   ```sh
   cp .env.example .env
   ```

2. Set `MONGODB_URI` and a unique, secure `JWT_SECRET` in `.env`.
3. Install packages and start the website and API:

   ```sh
   npm install
   npm run dev
   ```

4. Open the web address printed in the terminal. The default addresses are
   `http://localhost:5173` for the website and `http://localhost:4000` for the API.

For more setup and deployment help, see the [Deployment Guide](./07_Deployment_Guide.md).

## A few important notes

- AI-generated questions are for practice. They are not official or guaranteed exam
  questions.
- Review AI suggestions before relying on them.
- Payment checkout is included, but recurring subscription webhooks and full plan-based
  feature limits are not implemented.
