# 05 · AI Features

> **AI is optional.** The app can still manage topics, track progress, and make rule-based
> study plans without an AI account.

The server can use **Groq** or **Google Gemini** to create study content. Keep provider
keys private on the server.

## Set up an AI provider

Add a key for at least one provider to the server `.env` file:

```dotenv
GROQ_API_KEY=
GEMINI_API_KEY=
```

Optional settings let you choose the models and which provider to try first:

```dotenv
GROQ_MODEL=openai/gpt-oss-120b
GEMINI_MODEL=gemini-3.5-flash-lite
AI_PRIMARY_PROVIDER=groq
AI_FALLBACK_PROVIDER=gemini
```

The app tries the preferred provider first and can switch to another configured provider
if a request fails. It checks generated data before saving or showing it.

## What AI can help with

| Tool | What it does |
|---|---|
| Syllabus upload | Suggests topics from the document |
| Past-paper upload | Suggests topics that may match questions |
| Study tutor | Answers questions using relevant uploaded material |
| Study planner | Suggests a schedule for unfinished topics |
| Mock exam | Creates practice questions and answer guidance |
| Answer review | Gives feedback on written practice answers |
| Exam rescue | Suggests a short study plan for an upcoming exam |
| Virtual viva | Creates spoken practice questions and reviews answers |

Some tools need AI and another service. For example, spoken viva also needs Vapi
settings in the client.

## Reading uploaded documents

Document reading is partly handled by normal software, not AI:

- The app reads text from PDFs and DOCX files.
- OCR reads text from images and scanned PDF pages.
- The app finds likely questions and can suggest topic matches.
- AI can help suggest syllabus topics or match questions to topics.

Uploads are limited to 15 MB by default. Scanned PDFs can contain up to 30 pages per
upload. These limits can be changed through server settings.

## Keep AI output in perspective

- AI questions are practice material, not official or guaranteed exam questions.
- Topic matches and study plans are suggestions. Review them before using them.
- The app checks AI responses, but this does not guarantee they are correct.
- Never put Groq, Gemini, or Stripe secret keys in `client/.env` or commit them.
- Vapi's public key and assistant ID are designed for client configuration; they are not
  replacements for server-side secret keys.

## If AI is unavailable

Check that the server key and model name are correct, and that the provider account has
available quota. Requests can also fail because of provider outages or network issues.
`GET /api/health` reports whether a provider key is configured; it does not guarantee
that the provider is currently responding.
