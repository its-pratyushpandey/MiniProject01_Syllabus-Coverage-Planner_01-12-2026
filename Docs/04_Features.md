# 04 · Features

> **A quick look at what students, administrators, and the platform can do.**

## For students

### Organize study

- Create a workspace for each subject and exam.
- Add topics and track their priority, difficulty, and completion.
- See how much study time may remain and which topic to focus on next.

### Use study materials

- Upload PDF, DOCX, PNG, JPEG, WEBP, or TIFF files.
- Extract text from documents, including scanned pages with OCR.
- Upload past papers and review the questions found in them.
- Review and confirm suggested matches between questions and topics.
- Keep the latest five past papers for each syllabus.

### Plan and practise

- Create a rule-based study plan without AI.
- Create an AI study plan when an AI provider is configured.
- Add tasks and mark study sessions complete.
- Take mock exams and review scores and feedback.
- Use the tutor, revision reminders, exam rescue, and viva tools when configured.

### Check progress

- View syllabus completion, quiz results, and topics to revisit.
- Download a progress report as JSON or CSV.
- Save course, institution, and daily study-hour preferences.

## For administrators

- View summary data for all students or a selected institution.
- Add and remove institutions.
- Update topic priority categories.
- Search topics, review past-paper evidence, and record category decisions.

## Command-line app

The Python CLI can register or sign in, manage syllabi and topics, upload papers, update
progress, and request reports. It connects to the same API as the website.

## What needs extra setup?

| Feature | What it needs |
|---|---|
| Saving app data | MongoDB |
| AI tutor, generated plans, quizzes, and topic suggestions | Groq or Gemini server key |
| Spoken viva | Vapi settings in the client and an AI provider |
| Pro checkout | Stripe server key |
| Keeping uploaded files in production | Private, persistent file storage |

The app shows Free and Pro plans, but separate feature access by plan is not yet enforced.
See [AI Features](./05_AI_Features.md) for more about provider setup and AI behavior.
