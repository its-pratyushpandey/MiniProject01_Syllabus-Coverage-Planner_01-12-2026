import fs from 'node:fs/promises'
import path from 'node:path'
import pdf from 'pdf-parse/lib/pdf-parse.js'
import mammoth from 'mammoth'
import { createWorker } from 'tesseract.js'
import { getTesseractCacheDirectory, getUploadDirectory } from '../config/paths.js'

const imageTypes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/tiff'])

function createOcrWorker() {
  const cachePath = getTesseractCacheDirectory()
  return createWorker('eng', 1, { cachePath, langPath: cachePath })
}

async function extractPdfTextWithPdfJs(bytes) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const document = await getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, useSystemFonts: true }).promise
  try {
    const pages = []
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber)
      const content = await page.getTextContent()
      let previousY
      const text = content.items.reduce((acc, item) => {
        if (typeof item.str !== 'string' || !item.str.trim()) return acc
        const y = item.transform?.[5]
        const lineBreak = previousY !== undefined && typeof y === 'number' && Math.abs(y - previousY) > 2
        previousY = typeof y === 'number' ? y : previousY
        return `${acc}${acc ? lineBreak ? '\n' : ' ' : ''}${item.str}`
      }, '').trim()
      if (text) pages.push(`[Page ${pageNumber}]\n${text}`)
      page.cleanup()
    }
    return pages.join('\n\n').trim()
  } finally {
    await document.cleanup()
  }
}

async function extractScannedPdf(file) {
  const [{ getDocument }, { createCanvas }, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('@napi-rs/canvas'),
    createOcrWorker(),
  ])
  let document
  try {
    const bytes = await fs.readFile(file.path)
    document = await getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, useSystemFonts: true }).promise
    if (document.numPages > 30) throw Object.assign(new Error('Scanned PDFs are limited to 30 pages per upload. Split this file and try again.'), { status: 413 })
    const pages = []
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber)
      const viewport = page.getViewport({ scale: 1.5 })
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height))
      await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise
      const { data } = await worker.recognize(canvas.toBuffer('image/png'))
      if (data.text.trim()) pages.push(`[Page ${pageNumber}]\n${data.text.trim()}`)
      page.cleanup()
    }
    if (!pages.length) throw Object.assign(new Error('OCR could not read text from this PDF. Try a higher-resolution scan or upload a clear page image.'), { status: 422 })
    return pages.join('\n\n')
  } finally {
    await worker.terminate()
    await document?.cleanup()
  }
}

export async function extractDocument(file) {
  if (file.mimetype === 'application/pdf') {
    const bytes = await fs.readFile(file.path)
    try {
      const result = await pdf(bytes, {
        pagerender: async (page) => {
          const content = await page.getTextContent()
          let previousY
          const text = content.items.reduce((acc, item) => {
            if (typeof item.str !== 'string' || !item.str.trim()) return acc
            const y = item.transform?.[5]
            const lineBreak = previousY !== undefined && typeof y === 'number' && Math.abs(y - previousY) > 2
            previousY = typeof y === 'number' ? y : previousY
            return `${acc}${acc ? lineBreak ? '\n' : ' ' : ''}${item.str}`
          }, '').trim()
          return text ? `[Page ${page.pageIndex + 1}]\n${text}` : ''
        },
      })
      if (result.text.trim()) return result.text.trim()
    } catch (error) {
      console.warn(`pdf-parse text extraction failed; attempting pdf.js text extraction: ${error.message}`)
    }
    try {
      const pdfJsText = await extractPdfTextWithPdfJs(bytes)
      if (pdfJsText) return pdfJsText
    } catch (error) {
      console.warn(`pdf.js text extraction failed; attempting OCR: ${error.message}`)
    }
    return extractScannedPdf(file)
  }
  if (file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    const result = await mammoth.extractRawText({ path: file.path })
    return result.value.trim()
  }
  if (imageTypes.has(file.mimetype)) {
    const worker = await createOcrWorker()
    try {
      const result = await worker.recognize(file.path)
      return result.data.text.trim()
    } finally {
      await worker.terminate()
    }
  }
  throw Object.assign(new Error('Unsupported file type. Use PDF, DOCX, PNG, JPEG, WEBP, or TIFF.'), { status: 415 })
}

export async function removeStoredFile(storedName) {
  const root = getUploadDirectory()
  const target = path.resolve(root, path.basename(storedName))
  if (target.startsWith(`${path.resolve(root)}${path.sep}`)) await fs.rm(target, { force: true })
}

export function parseQuestionLines(text) {
  const lines = text.split(/\n+/).map((line) => line.replace(/\s+/g, ' ').trim())
  const candidates = lines.flatMap((line) => line.split(/(?=(?:Q(?:uestion)?\s*)?\d{1,2}(?:\([a-z0-9]+\))?[.)])/i))
  const questionCue = /(?:\?|(?:\d+\s*(?:marks?|mks?|points?))|(?:\b(?:explain|describe|define|derive|calculate|compare|contrast|discuss|differentiate|distinguish|state|list|write|illustrate|prove|solve|find|show|design|implement|analyze|evaluate|summarize|sketch|draw|what|how|why)\b))/i
  return candidates
    .filter((line) => line.length >= 12 && questionCue.test(line))
    .slice(0, 100)
    .map((question, index) => {
      const number = question.match(/^(?:Q(?:uestion)?\s*)?(\d{1,2}(?:\.\d+)?(?:\([a-z0-9]+\))?)\s*[.)]?/i)?.[1] || String(index + 1)
      const normalized = question.replace(/^(?:Q(?:uestion)?\s*)?\d{1,2}(?:\.\d+)?(?:\([a-z0-9]+\))?\s*[.)]?\s*/i, '').trim()
      const textValue = normalized || question
      return {
        number,
        text: textValue,
        marks: Number(question.match(/(\d+)\s*(?:marks?|mks?|points?)/i)?.[1] || 0),
        type: /\b(?:choose|select|which of the following|true or false|mcq)\b/i.test(question)
          ? 'objective'
          : textValue.length < 110 ? 'short-answer' : 'descriptive',
      }
    })
}

const stopWords = new Set(['what', 'which', 'when', 'where', 'with', 'from', 'that', 'this', 'explain', 'describe', 'define', 'discuss', 'compare', 'marks', 'short', 'note', 'notes', 'write', 'about', 'into', 'using', 'between'])

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 3 && !stopWords.has(word))
}

function buildTfVector(tokens, idf) {
  const counts = new Map()
  for (const token of tokens) counts.set(token, (counts.get(token) || 0) + 1)
  const vec = new Map()
  let normSq = 0
  for (const [term, tf] of counts.entries()) {
    const weight = tf * (idf.get(term) || 1)
    vec.set(term, weight)
    normSq += weight * weight
  }
  return { vec, norm: Math.sqrt(normSq) }
}

function cosineSimilarity(a, b) {
  if (!a.norm || !b.norm) return 0
  let dot = 0
  for (const [term, weight] of a.vec.entries()) {
    const other = b.vec.get(term)
    if (other) dot += weight * other
  }
  return dot / (a.norm * b.norm)
}

export function suggestTopicMatches(questions, topics) {
  if (!questions.length || !topics.length) return []
  const topicDocs = topics.map((topic) => ({
    id: topic._id.toString(),
    nameLower: topic.name.toLowerCase().trim(),
    tokens: tokenize(`${topic.name} ${topic.name} ${topic.unit || ''} ${topic.subject}`),
  }))
  const questionTokensList = questions.map((question) => tokenize(question.text))

  // Compute IDF across topics + questions corpus
  const allDocs = [...topicDocs.map((t) => t.tokens), ...questionTokensList]
  const df = new Map()
  for (const tokens of allDocs) {
    for (const uniqueTerm of new Set(tokens)) {
      df.set(uniqueTerm, (df.get(uniqueTerm) || 0) + 1)
    }
  }
  const totalDocs = allDocs.length
  const idf = new Map()
  for (const [term, freq] of df.entries()) {
    idf.set(term, Math.log((totalDocs + 1) / (freq + 1)) + 1)
  }

  const topicVectors = topicDocs.map((topic) => ({
    ...topic,
    tfidf: buildTfVector(topic.tokens, idf),
  }))

  return questions.map((question, index) => {
    const qLower = question.text.toLowerCase()
    const qTfidf = buildTfVector(questionTokensList[index], idf)
    let bestId = null
    let bestScore = 0
    for (const topic of topicVectors) {
      if (!topic.tokens.length) continue
      const sim = cosineSimilarity(qTfidf, topic.tfidf)
      const phraseBoost = topic.nameLower.length >= 4 && qLower.includes(topic.nameLower) ? 0.35 : 0
      const combined = Math.round(Math.min(1, sim + phraseBoost) * 100)
      if (combined > bestScore) {
        bestScore = combined
        bestId = topic.id
      }
    }
    return bestId && bestScore >= 25
      ? { questionIndex: index, topicId: bestId, confidence: Math.min(82, bestScore) }
      : { questionIndex: index, topicId: null, confidence: 0 }
  })
}

export function safeExtractedText(text) {
  return text.slice(0, 60_000).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
}
