# 06 · API Reference

> **For developers:** the API is how the website and command-line app talk to the server.

All API paths start with `/api`. When running locally, the API address is
`http://localhost:4000`.

Most requests send and receive JSON. File uploads use `multipart/form-data`. Sign-in
creates a `session` cookie, which the browser sends with protected requests.

## Health checks

| Method | Path | Who can use it? | Purpose |
|---|---|---|---|
| `GET` | `/health` | Anyone | Check whether the API is running |
| `GET` | `/health/ready` | Anyone | Check whether MongoDB is connected |

## Accounts

| Method | Path | Who can use it? | Purpose |
|---|---|---|---|
| `POST` | `/auth/register` | Anyone | Create an account |
| `POST` | `/auth/login` | Anyone | Sign in |
| `POST` | `/auth/logout` | Anyone | Sign out |
| `GET` | `/auth/me` | Signed-in user | Get the current account |
| `PATCH` | `/auth/me` | Signed-in user | Update account settings |
| `POST` | `/auth/change-password` | Signed-in user | Change the password |

## Syllabi and topics

These routes need a student account. A student can only access their own records.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/syllabi` | List your syllabi |
| `POST` | `/syllabi` | Create a syllabus |
| `GET` | `/syllabi/:id` | Get a syllabus, its topics, and papers |
| `PATCH` | `/syllabi/:id` | Update a syllabus |
| `DELETE` | `/syllabi/:id` | Delete a syllabus and its related data |
| `POST` | `/syllabi/:id/topics` | Add a topic |
| `PATCH` | `/syllabi/:id/topics/:topicId` | Update a topic or its progress |
| `DELETE` | `/syllabi/:id/topics/:topicId` | Delete a topic |
| `POST` | `/syllabi/:id/auto-prioritize` | Set topic priorities from available evidence |
| `GET` | `/syllabi/:id/study-estimate` | Estimate remaining study time |
| `POST` | `/syllabi/:id/study-plan/deterministic` | Create a rule-based study plan |
| `GET` | `/syllabi/:id/report` | Get a progress report as JSON |
| `GET` | `/syllabi/:id/report.csv` | Download a progress report as CSV |

## Documents and past papers

Uploads use `multipart/form-data`. Supported types are PDF, DOCX, PNG, JPEG, WEBP, and
TIFF. Use the `documents` field for document uploads (up to 10 files) and `document` for
a past paper.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/documents/syllabi/:syllabusId` | List uploaded documents |
| `POST` | `/documents/syllabi/:syllabusId` | Upload documents |
| `POST` | `/documents/syllabi/:syllabusId/papers` | Upload a past paper |
| `GET` | `/documents/papers/:paperId` | Get a paper and its questions |
| `PATCH` | `/documents/papers/:paperId` | Update paper details |
| `POST` | `/documents/papers/:paperId/questions` | Add a question |
| `PATCH` | `/documents/papers/:paperId/questions/:questionId` | Edit a question or its topic match |
| `DELETE` | `/documents/papers/:paperId/questions/:questionId` | Delete a question |
| `POST` | `/documents/papers/:paperId/auto-map` | Suggest topics for paper questions |
| `DELETE` | `/documents/papers/:paperId` | Delete a paper and its file |
| `DELETE` | `/documents/documents/:documentId` | Delete a document and its file |

## Study tools

These routes need a student account. Routes that generate content also need an AI
provider.

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/ai/tutor` | Ask the study tutor a question |
| `GET` | `/ai/tutor/:syllabusId` | Get tutor messages |
| `DELETE` | `/ai/tutor/:syllabusId` | Clear tutor messages |
| `POST` | `/ai/study-plan` | Create an AI study plan |
| `GET` | `/ai/study-plan/:syllabusId` | Get the latest study plan |
| `POST` | `/ai/study-plan/:syllabusId/tasks` | Add a plan task |
| `PATCH` | `/ai/study-plan/:planId/tasks/:taskId` | Edit or complete a task |
| `DELETE` | `/ai/study-plan/:planId/tasks/:taskId` | Delete a task |
| `POST` | `/ai/quiz` | Create a mock exam |
| `GET` | `/ai/quizzes/:syllabusId` | List completed mock exams |
| `POST` | `/ai/quiz/:attemptId/submit` | Submit answers and get feedback |
| `GET` | `/ai/quiz/:attemptId` | Get a mock exam attempt |
| `GET` | `/ai/revisions/:syllabusId` | List revision reminders |
| `PATCH` | `/ai/revisions/:revisionId` | Update a revision reminder |
| `GET` | `/ai/analytics/:syllabusId` | Get progress and study suggestions |
| `POST` | `/ai/rescue` | Create an exam rescue plan |
| `POST` | `/ai/viva` | Start a spoken viva |
| `GET` | `/ai/vivas/:syllabusId` | List viva attempts |
| `GET` | `/ai/viva/:attemptId` | Get a viva attempt |
| `POST` | `/ai/viva/:attemptId/answer` | Submit a viva answer |

The rule-based study planner is under `/syllabi/:id` and does not need an AI provider.

## Administrator

These routes need an administrator account.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/admin/overview` | View summary counts; can filter by institution |
| `GET` | `/admin/categories` | List topic priority categories |
| `PATCH` | `/admin/categories/:key` | Update a category |
| `GET` | `/admin/institutions` | List institutions |
| `POST` | `/admin/institutions` | Add an institution |
| `DELETE` | `/admin/institutions/:id` | Remove an institution |
| `GET` | `/admin/topics` | Search and list topics |
| `GET` | `/admin/topics/:topicId/history` | View topic category history |
| `PATCH` | `/admin/topics/:topicId` | Set a topic category |
| `GET` | `/admin/performance` | View institution performance summaries |

## Payments

| Method | Path | Who can use it? | Purpose |
|---|---|---|---|
| `GET` | `/billing/plans` | Student | List available plans |
| `POST` | `/billing/checkout` | Student | Start Stripe checkout |
| `POST` | `/billing/verify` | Student | Check a completed checkout |

## Common errors

| Status | Meaning |
|---|---|
| `400` | The request is missing information or contains invalid data |
| `401` | Sign-in is required |
| `403` | This account does not have access |
| `404` | The requested item was not found |
| `409` | The request conflicts with existing data or state |
| `413` | The uploaded file is too large |
| `422` | The request cannot be completed in the current state |
| `502` | An external service, such as an AI provider, failed |
| `503` | MongoDB or a required optional service is unavailable |

Sign-in and AI requests have rate limits. The browser sends the session cookie
automatically when configured for the same site.
