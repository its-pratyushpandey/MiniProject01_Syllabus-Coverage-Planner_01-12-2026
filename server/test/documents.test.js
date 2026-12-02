import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createCanvas } from '@napi-rs/canvas'
import { extractDocument, parseQuestionLines, safeExtractedText, suggestTopicMatches } from '../src/services/documents.js'
import { generateJson, normalizePlanDate, normalizeTextKey, parseAIOutput, resolveChoiceAnswer } from '../src/services/ai.js'
import { z } from 'zod'

test('question extraction keeps plausible question lines and derives displayed marks', () => {
  const questions = parseQuestionLines('1. Define a relational database. (2 marks)\nThis is a very short line.\nExplain how normalization reduces data redundancy?')
  assert.equal(questions.length, 2)
  assert.equal(questions[0].marks, 2)
  assert.match(questions[1].text, /normalization/)
})

test('question extraction handles sub-numbered questions and additional exam verbs', () => {
  const questions = parseQuestionLines('Q1(a) Differentiate between BCNF and 3NF. (8 marks)\n2. List ACID properties (4 mks)')
  assert.equal(questions.length, 2)
  assert.equal(questions[0].number, '1(a)')
  assert.equal(questions[0].marks, 8)
  assert.equal(questions[1].marks, 4)
})

test('keyword topic matcher links questions to matching syllabus topics', () => {
  const matches = suggestTopicMatches(
    [{ text: 'Explain BCNF normalization with an example' }, { text: 'Describe unrelated astronomy topic' }],
    [{ _id: 't1', subject: 'DBMS', unit: 'Unit 2', name: 'Normalization and BCNF' }],
  )
  assert.equal(matches[0].topicId, 't1')
  assert.ok(matches[0].confidence >= 25)
  assert.equal(matches[1].topicId, null)
})

test('OCR extraction reads text from generated PNG image without leaving root cache files', async () => {
  const canvas = createCanvas(420, 90)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, 420, 90)
  ctx.fillStyle = '#000000'
  ctx.font = '22px sans-serif'
  ctx.fillText('1. Define DBMS (5 marks)', 15, 52)
  const tempFile = path.join(os.tmpdir(), `ocr-test-${Date.now()}.png`)
  await fs.writeFile(tempFile, canvas.toBuffer('image/png'))
  try {
    const text = await extractDocument({ path: tempFile, mimetype: 'image/png' })
    assert.match(text, /DBMS/i)
  } finally {
    await fs.rm(tempFile, { force: true })
  }
})

test('extracted text is bounded and removes control characters', () => {
  const cleaned = safeExtractedText(`Topic\u0000 notes`)
  assert.equal(cleaned, 'Topic notes')
  assert.equal(safeExtractedText('x'.repeat(60_001)).length, 60_000)
})

test('AI output normalization helpers handle MCQ choice letters, text keys, and plan dates', () => {
  const choices = ['First Normal Form', 'Second Normal Form', 'Third Normal Form', 'BCNF']
  assert.equal(resolveChoiceAnswer(choices, 'B'), 'Second Normal Form')
  assert.equal(resolveChoiceAnswer(choices, 'third normal form '), 'Third Normal Form')
  assert.equal(normalizeTextKey('  Cell   Structure '), 'cell structure')
  assert.equal(normalizePlanDate('2026-12-10'), '2026-12-10T12:00:00.000Z')
  assert.equal(normalizePlanDate('not-a-date'), null)
})

test('model output validation reports invalid AI data as an upstream failure', () => {
  assert.throws(
    () => parseAIOutput(z.object({ response: z.string() }), { response: 12 }),
    (error) => error.status === 502 && /invalid structured data/.test(error.message),
  )
})

test('AI actions fail clearly when no provider is configured', async () => {
  const keys = ['GEMINI_API_KEY', 'GROQ_API_KEY']
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]))
  for (const key of keys) delete process.env[key]
  try {
    await assert.rejects(generateJson('Return JSON only.'), (error) => error.status === 503 && /not configured/.test(error.message))
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key]
      else process.env[key] = previous[key]
    }
  }
})

test('Groq uses Chat Completions JSON mode and defaults to openai/gpt-oss-120b', async () => {
  const keys = ['GEMINI_API_KEY', 'GROQ_API_KEY', 'AI_PRIMARY_PROVIDER', 'AI_FALLBACK_PROVIDER']
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]))
  const originalFetch = globalThis.fetch
  process.env.GEMINI_API_KEY = ''
  process.env.GROQ_API_KEY = 'gsk_test_key'
  process.env.AI_PRIMARY_PROVIDER = 'groq'
  process.env.AI_FALLBACK_PROVIDER = 'gemini'
  let requestUrl
  let requestBody
  globalThis.fetch = async (url, options) => {
    requestUrl = url
    requestBody = JSON.parse(options.body)
    return new Response(JSON.stringify({
      choices: [{ message: { content: '```json\n{"ok":true}\n```' } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }

  try {
    const response = await generateJson('Return a JSON object.')
    assert.equal(requestUrl, 'https://api.groq.com/openai/v1/chat/completions')
    assert.equal(requestBody.model, 'openai/gpt-oss-120b')
    assert.deepEqual(requestBody.response_format, { type: 'json_object' })
    assert.deepEqual(response, { result: { ok: true }, provider: 'groq' })
  } finally {
    globalThis.fetch = originalFetch
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key]
      else process.env[key] = previous[key]
    }
  }
})

test('Gemini sends x-goog-api-key header and falls back cleanly when primary fails', async () => {
  const keys = ['GEMINI_API_KEY', 'GROQ_API_KEY', 'AI_PRIMARY_PROVIDER', 'AI_FALLBACK_PROVIDER']
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]))
  const originalFetch = globalThis.fetch
  process.env.GROQ_API_KEY = 'gsk_test_key'
  process.env.GEMINI_API_KEY = 'gemini_test_key'
  process.env.AI_PRIMARY_PROVIDER = 'groq'
  process.env.AI_FALLBACK_PROVIDER = 'gemini'
  let geminiUrl
  let geminiHeaders
  let geminiBody
  globalThis.fetch = async (url, options) => {
    if (String(url).includes('api.groq.com')) {
      return new Response(JSON.stringify({ error: { message: 'Temporary rate limit' } }), { status: 429 })
    }
    geminiUrl = url
    geminiHeaders = options.headers
    geminiBody = JSON.parse(options.body)
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }

  try {
    const response = await generateJson('Return a JSON object.')
    assert.equal(geminiUrl, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent')
    assert.equal(geminiHeaders['x-goog-api-key'], 'gemini_test_key')
    assert.equal(geminiBody.generationConfig.responseMimeType, 'application/json')
    assert.deepEqual(response, { result: { ok: true }, provider: 'gemini' })
  } finally {
    globalThis.fetch = originalFetch
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key]
      else process.env[key] = previous[key]
    }
  }
})

test('AI output schema failures fall back to another configured provider', async () => {
  const keys = ['GEMINI_API_KEY', 'GROQ_API_KEY', 'AI_PRIMARY_PROVIDER', 'AI_FALLBACK_PROVIDER']
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]))
  const originalFetch = globalThis.fetch
  process.env.GROQ_API_KEY = 'gsk_test_key'
  process.env.GEMINI_API_KEY = 'gemini_test_key'
  process.env.AI_PRIMARY_PROVIDER = 'groq'
  process.env.AI_FALLBACK_PROVIDER = 'gemini'
  globalThis.fetch = async (url) => {
    if (String(url).includes('api.groq.com')) {
      return new Response(JSON.stringify({
        choices: [{ message: { content: '{"ok":"wrong type"}' } }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }

  try {
    const schema = z.object({ ok: z.boolean() })
    const response = await generateJson('Return a valid object.', schema)
    assert.deepEqual(response, { result: { ok: true }, provider: 'gemini' })
  } finally {
    globalThis.fetch = originalFetch
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key]
      else process.env[key] = previous[key]
    }
  }
})

test('AI provider retries once when structured output is invalid', async () => {
  const keys = ['GEMINI_API_KEY', 'GROQ_API_KEY', 'AI_PRIMARY_PROVIDER', 'AI_FALLBACK_PROVIDER']
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]))
  const originalFetch = globalThis.fetch
  process.env.GROQ_API_KEY = 'gsk_test_key'
  process.env.GEMINI_API_KEY = ''
  process.env.AI_PRIMARY_PROVIDER = 'groq'
  process.env.AI_FALLBACK_PROVIDER = 'gemini'
  let calls = 0
  globalThis.fetch = async () => {
    calls += 1
    const content = calls === 1 ? '{"ok":"wrong type"}' : '{"ok":true}'
    return new Response(JSON.stringify({
      choices: [{ message: { content } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }

  try {
    const response = await generateJson('Return a valid object.', z.object({ ok: z.boolean() }))
    assert.deepEqual(response, { result: { ok: true }, provider: 'groq' })
    assert.equal(calls, 2)
  } finally {
    globalThis.fetch = originalFetch
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key]
      else process.env[key] = previous[key]
    }
  }
})

test('Groq retries HTTP 400 with a compatibility request', async () => {
  const keys = ['GEMINI_API_KEY', 'GROQ_API_KEY', 'AI_PRIMARY_PROVIDER', 'AI_FALLBACK_PROVIDER']
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]))
  const originalFetch = globalThis.fetch
  process.env.GROQ_API_KEY = 'gsk_test_key'
  process.env.GEMINI_API_KEY = ''
  process.env.AI_PRIMARY_PROVIDER = 'groq'
  process.env.AI_FALLBACK_PROVIDER = 'gemini'
  const requests = []
  globalThis.fetch = async (_url, options) => {
    requests.push(JSON.parse(options.body))
    if (requests.length === 1) {
      return new Response(JSON.stringify({
        error: { message: 'response_format is not supported for this request' },
      }), { status: 400, headers: { 'Content-Type': 'application/json' } })
    }
    return new Response(JSON.stringify({
      choices: [{ message: { content: '{"ok":true}' } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }

  try {
    const response = await generateJson('Return a valid object.', z.object({ ok: z.boolean() }))
    assert.deepEqual(response, { result: { ok: true }, provider: 'groq' })
    assert.equal(requests.length, 2)
    assert.deepEqual(requests[0].response_format, { type: 'json_object' })
    assert.equal(requests[1].response_format, undefined)
    assert.equal(requests[1].max_completion_tokens, 8192)
    assert.equal(requests[1].messages.length, 1)
  } finally {
    globalThis.fetch = originalFetch
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key]
      else process.env[key] = previous[key]
    }
  }
})

test('AI provider errors report safe actionable causes without exposing upstream details', async () => {
  const keys = ['GEMINI_API_KEY', 'GROQ_API_KEY', 'AI_PRIMARY_PROVIDER', 'AI_FALLBACK_PROVIDER']
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]))
  const originalFetch = globalThis.fetch
  process.env.GROQ_API_KEY = 'gsk_test_key'
  process.env.GEMINI_API_KEY = ''
  process.env.AI_PRIMARY_PROVIDER = 'groq'
  process.env.AI_FALLBACK_PROVIDER = 'gemini'
  globalThis.fetch = async () => new Response(JSON.stringify({
    error: { message: 'private upstream detail' },
  }), { status: 401, headers: { 'Content-Type': 'application/json' } })

  try {
    await assert.rejects(generateJson('Return a valid object.'), (error) => {
      assert.equal(error.status, 502)
      assert.match(error.publicMessage, /Groq rejected the configured API key \(HTTP 401\)/)
      assert.doesNotMatch(error.publicMessage, /private upstream detail/)
      return true
    })
  } finally {
    globalThis.fetch = originalFetch
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key]
      else process.env[key] = previous[key]
    }
  }
})
