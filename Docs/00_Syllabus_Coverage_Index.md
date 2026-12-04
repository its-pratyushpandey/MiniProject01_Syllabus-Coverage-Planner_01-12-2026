# Syllabus Coverage Planner

> **A simple guide to the project** — what it does, how it works, and how to run it.

Choose a page below to get started. The guides use plain language and describe what is
currently in the codebase. Features that need an external service are marked as optional.

## Project guides

| # | Guide | What you’ll find |
|:--:|---|---|
| 01 | [Project Overview](./01_Project_Overview.md) | What the app does and how to start it |
| 02 | [Architecture & Design](./02_Architecture_and_Design.md) | How the parts of the app work together |
| 03 | [Database Design](./03_Database_Design.md) | What information the app saves |
| 04 | [Features](./04_Features.md) | What students and administrators can do |
| 05 | [AI Features](./05_AI_Features.md) | How AI and document reading work |
| 06 | [API Reference](./06_API_Reference.md) | How the web app and API communicate |
| 07 | [Deployment Guide](./07_Deployment_Guide.md) | Setup, configuration, and deployment |

## Project layout

```text
.
├── app.py          # Python command-line app
├── cli/            # CLI commands and API connection
├── client/         # React website
├── server/         # Express API and MongoDB models
└── Docs/           # Project guides
```

## Technology

- **Website:** React, TypeScript, Vite, and Tailwind CSS
- **API:** Node.js and Express
- **Database:** MongoDB
- **Command line:** Python
- **Optional services:** Groq or Gemini for AI, Vapi for voice, and Stripe for payments

<sub>Start with the [Project Overview](./01_Project_Overview.md). For setup steps, see
the [Deployment Guide](./07_Deployment_Guide.md).</sub>
