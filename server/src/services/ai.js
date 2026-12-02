const timeoutMs = 45_000

function providerKey(provider) {
  if (provider === 'gemini') return process.env.GEMINI_API_KEY
  if (provider === 'groq') return process.env.GROQ_API_KEY
  return undefined
}

function providerConfigured(provider) {
  return Boolean(providerKey(provider))
}

async function callGemini(prompt) {
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': process.env.GEMINI_API_KEY,
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.3 },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  })
  const body = await response.json()
  if (!response.ok) throw Object.assign(new Error(body.error?.message || `Gemini returned HTTP ${response.status}`), { providerStatus: response.status })
  const text = body.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('')
  if (!text) throw new Error('Gemini returned an empty response.')
  return text
}

async function callGroq(prompt, { compatibilityMode = false } = {}) {
  const model = process.env.GROQ_MODEL || 'openai/gpt-oss-120b'
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: compatibilityMode
        ? [{ role: 'user', content: `Return only valid JSON matching the requested output shape.\n${prompt}` }]
        : [
            { role: 'system', content: 'Return only valid JSON matching the requested output shape.' },
            { role: 'user', content: prompt },
          ],
      ...(compatibilityMode
        ? { max_completion_tokens: 8192 }
        : { response_format: { type: 'json_object' }, temperature: 0.3 }),
    }),
    signal: AbortSignal.timeout(timeoutMs),
  })
  const body = await response.json()
  if (!response.ok) throw Object.assign(new Error(body.error?.message || `Groq returned HTTP ${response.status}`), {
    providerStatus: response.status,
    providerMessage: body.error?.message,
  })
  const text = body.choices?.[0]?.message?.content
  if (!text) throw new Error('Groq returned an empty response.')
  return text
}

async function callGroqWithCompatibility(prompt) {
  try {
    return await callGroq(prompt)
  } catch (error) {
    if (error.providerStatus !== 400) throw error
    try {
      return await callGroq(prompt, { compatibilityMode: true })
    } catch (compatibilityError) {
      throw Object.assign(new AggregateError([error, compatibilityError], 'Groq standard and compatibility requests failed.'), {
        providerStatus: compatibilityError.providerStatus,
        providerMessage: compatibilityError.providerMessage || error.providerMessage,
      })
    }
  }
}

function extractJson(text) {
  const clean = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  try {
    return JSON.parse(clean)
  } catch {
    const start = clean.indexOf('{')
    const end = clean.lastIndexOf('}')
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(clean.slice(start, end + 1))
      } catch {
        // Continue to a normalized parsing error below.
      }
    }
    throw Object.assign(new Error('Model response was not valid JSON.'), { code: 'AI_INVALID_JSON' })
  }
}

function summarizeProviderFailure({ provider, error }) {
  const providerName = `${provider[0].toUpperCase()}${provider.slice(1)}`
  if (error.providerStatus === 401 || error.providerStatus === 403) {
    return `${providerName} rejected the configured API key (HTTP ${error.providerStatus}).`
  }
  if (error.providerStatus === 429) return `${providerName} rate limit or quota was reached.`
  if (error.providerStatus === 404) return `${providerName} could not find the configured model.`
  if (error.providerStatus === 400) {
    const detail = String(error.providerMessage || '').toLowerCase()
    if (/model.*(not found|unsupported|unavailable)|(?:not found|unsupported|unavailable).*model/.test(detail)) {
      return `${providerName} could not find the configured model.`
    }
    if (/response_format|json.*(?:unsupported|invalid)|(?:unsupported|invalid).*json/.test(detail)) {
      return `${providerName} rejected the JSON response format.`
    }
    if (/temperature|reasoning_effort|unsupported parameter/.test(detail)) {
      return `${providerName} rejected a request parameter.`
    }
    if (/context|token limit|too many tokens/.test(detail)) {
      return `${providerName} rejected the request because it exceeded a token or context limit.`
    }
    return `${providerName} rejected the configured model or request (HTTP 400).`
  }
  if (error.providerStatus >= 500) return `${providerName} is temporarily unavailable (HTTP ${error.providerStatus}).`
  if (error.code === 'AI_INVALID_JSON') return `${providerName} returned invalid JSON.`
  if (error.code === 'AI_INVALID_OUTPUT') return `${providerName} returned data that did not match the required format.`
  if (error.name === 'TimeoutError' || error.name === 'AbortError') return `${providerName} timed out.`
  return `${providerName} could not complete the request.`
}

export async function generateJson(prompt, schema) {
  const preferred = process.env.AI_PRIMARY_PROVIDER || 'groq'
  const fallback = process.env.AI_FALLBACK_PROVIDER || (preferred === 'gemini' ? 'groq' : 'gemini')
  const providers = [...new Set([preferred, fallback, 'groq', 'gemini'])].filter(
    (name) => ['gemini', 'groq'].includes(name) && providerConfigured(name),
  )
  if (!providers.length) {
    const error = new Error('AI is not configured. Add a Groq or Gemini API key to the server environment to use this feature.')
    error.status = 503
    error.publicMessage = error.message
    throw error
  }
  const failures = []
  for (const provider of providers) {
    let requestPrompt = prompt
    for (let attempt = 0; attempt < (schema ? 2 : 1); attempt += 1) {
      let raw
      try {
        raw = provider === 'gemini' ? await callGemini(requestPrompt) : await callGroqWithCompatibility(requestPrompt)
      } catch (error) {
        failures.push({ provider, error })
        break
      }

      try {
        const result = extractJson(raw)
        return { result: schema ? parseAIOutput(schema, result) : result, provider }
      } catch (error) {
        failures.push({ provider, error })
        if (attempt > 0 || !schema || !['AI_INVALID_JSON', 'AI_INVALID_OUTPUT'].includes(error.code)) break
        requestPrompt = `${prompt}\nYour previous response did not match the required JSON format. Return a complete response that strictly matches the requested fields, using the exact supplied topic IDs and names. Do not include markdown or extra text.`
      }
    }
  }
  const error = new AggregateError(
    failures.map(({ error: providerError }) => providerError),
    `AI request failed. ${failures.map(({ provider, error: providerError }) => `${provider}: ${providerError.message}`).join(' · ')}`,
  )
  error.status = 502
  error.publicMessage = `AI generation failed. ${failures.map(summarizeProviderFailure).join(' ')} Check the provider key and model in the server configuration, or configure a fallback provider.`
  throw error
}

export function parseAIOutput(schema, value) {
  try {
    return schema.parse(value)
  } catch (cause) {
    throw Object.assign(new Error('The AI provider returned incomplete or invalid structured data. Please retry.'), {
      status: 502,
      code: 'AI_INVALID_OUTPUT',
      publicMessage: 'The AI provider returned an incomplete response. Please retry; if this continues, check the server logs.',
      cause,
    })
  }
}

export function aiStatus() {
  return {
    configured: providerConfigured('gemini') || providerConfigured('groq'),
    providers: {
      gemini: providerConfigured('gemini'),
      groq: providerConfigured('groq'),
    },
  }
}

export function normalizeTextKey(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLowerCase()
}

export function resolveChoiceAnswer(choices, answer) {
  if (!Array.isArray(choices) || !choices.length) return answer
  const cleanAnswer = String(answer || '').trim()
  const exact = choices.find((choice) => choice === cleanAnswer)
  if (exact) return exact
  const caseMatch = choices.find((choice) => choice.trim().toLowerCase() === cleanAnswer.toLowerCase())
  if (caseMatch) return caseMatch
  const letterMatch = cleanAnswer.match(/^([A-Da-d])(?:[.):\s]|$)/)
  if (letterMatch) {
    const idx = letterMatch[1].toUpperCase().charCodeAt(0) - 65
    if (idx >= 0 && idx < choices.length) return choices[idx]
  }
  return cleanAnswer
}

export function normalizePlanDate(value) {
  const raw = String(value || '').trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `${raw}T12:00:00.000Z`
  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}
