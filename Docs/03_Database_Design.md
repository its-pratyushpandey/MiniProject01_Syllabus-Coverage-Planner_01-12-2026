# 03 · Database Design

> **What the app saves and how the information is connected.**

The app saves its records in MongoDB. The files users upload are stored separately.
Database models are in `server/src/models/`.

## Main records

| Record | What it stores |
|---|---|
| **User** | Name, email, password hash, role, course, and study settings |
| **Institution** | Institution name and short code |
| **Syllabus** | A student's subject, exam date, and notes |
| **Topic** | A syllabus topic, its priority, difficulty, and progress |
| **Past paper** | Paper details and the questions found in it |
| **Source document** | Details and extracted text from a syllabus or study document |
| **Study plan** | Study, revision, practice, and break tasks |

## Study and history records

The app also saves mock exam attempts, revision reminders, completed study sessions,
progress history, tutor messages, and viva attempts. Admin topic decisions are saved with
their notes so they can be reviewed later.

## How records connect

- A user can have many syllabi.
- A syllabus can have many topics, papers, documents, plans, and test results.
- Paper questions can be linked to one or more topics.
- Study plan tasks can be linked to a topic.
- An institution can be linked to users and syllabi.

```mermaid
erDiagram
    USER ||--o{ SYLLABUS : creates
    SYLLABUS ||--o{ TOPIC : contains
    SYLLABUS ||--o{ PAST_PAPER : has
    SYLLABUS ||--o{ SOURCE_DOCUMENT : has
    PAST_PAPER ||--o{ QUESTION : contains
    QUESTION }o--o{ TOPIC : matches
    SYLLABUS ||--o{ STUDY_PLAN : has
    STUDY_PLAN ||--o{ TASK : contains
```

## Keeping data consistent

The database has rules to prevent duplicate accounts, syllabi, and topics. For example,
an email address can only belong to one user, and the same topic cannot be added twice
to the same syllabus with the same subject and unit.

Indexes help the app quickly find records by owner, syllabus, and date.

## Uploaded files

- Files are saved in the folder set by `UPLOAD_DIR`; they are not stored in MongoDB.
- The database keeps the file name, type, and extracted text.
- The app keeps the latest five past papers for each syllabus.
- Deleting a syllabus also removes its related records and uploaded files.
- Back up and protect file storage separately from the database.

## Privacy

Student routes only return records for the signed-in student's account. Admin routes
allow broader views and therefore require an administrator account. Do not make private
student information or uploaded content public.
