import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile, execFileSync, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import fs from 'node:fs/promises'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import mongoose from 'mongoose'
import { createCanvas } from '@napi-rs/canvas'
import { createApp, ensureConfiguredAdmin } from '../src/app.js'
import { projectRoot } from '../src/config/paths.js'

const execFileAsync = promisify(execFile)

function findMongodBinary() {
  for (const candidate of ['/opt/homebrew/bin/mongod', '/usr/local/bin/mongod', 'mongod']) {
    try {
      execFileSync(candidate, ['--version'], { stdio: 'ignore' })
      return candidate
    } catch {
      // try next
    }
  }
  return null
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 0
      server.close((err) => (err ? reject(err) : resolve(port)))
    })
    server.on('error', reject)
  })
}

async function waitForPort(port, host = '127.0.0.1', timeoutMs = 15000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      await new Promise((resolve, reject) => {
        const socket = net.createConnection({ port, host }, () => {
          socket.end()
          resolve()
        })
        socket.on('error', reject)
      })
      return
    } catch {
      await new Promise((r) => setTimeout(r, 150))
    }
  }
  throw new Error(`Timed out waiting for port ${port}`)
}

function createCookieClient(baseUrl) {
  let cookie = ''
  return async function request(route, { method = 'GET', json, body, headers = {} } = {}) {
    const reqHeaders = { ...headers }
    if (cookie) reqHeaders.Cookie = cookie
    let reqBody = body
    if (json !== undefined) {
      reqHeaders['Content-Type'] = 'application/json'
      reqBody = JSON.stringify(json)
    }
    const res = await fetch(`${baseUrl}${route}`, { method, headers: reqHeaders, body: reqBody })
    const setCookie = res.headers.get('set-cookie')
    if (setCookie) cookie = setCookie.split(';')[0]
    const text = await res.text()
    let data = null
    try { data = text ? JSON.parse(text) : null } catch { data = text }
    return { status: res.status, data }
  }
}

function makeTestPngBuffer(lines) {
  const canvas = createCanvas(700, 180)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, 700, 180)
  ctx.fillStyle = '#000000'
  ctx.font = '22px sans-serif'
  lines.forEach((line, index) => ctx.fillText(line, 20, 45 + index * 40))
  return canvas.toBuffer('image/png')
}

const mongodBin = findMongodBinary()

test('full end-to-end API integration across auth, role separation, CRUD, 5-paper limit, deterministic planner, admin review, and AI tools', { skip: !mongodBin }, async () => {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'syllabus-int-'))
  const dbPath = path.join(tempRoot, 'db')
  const uploadDir = path.join(tempRoot, 'uploads')
  await fs.mkdir(dbPath, { recursive: true })
  await fs.mkdir(uploadDir, { recursive: true })

  const mongoPort = await getFreePort()
  const mongod = spawn(mongodBin, ['--dbpath', dbPath, '--port', String(mongoPort), '--bind_ip', '127.0.0.1'], {
    stdio: 'ignore',
  })

  const envBackup = {
    JWT_SECRET: process.env.JWT_SECRET,
    UPLOAD_DIR: process.env.UPLOAD_DIR,
    ADMIN_EMAIL: process.env.ADMIN_EMAIL,
    ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
    ADMIN_BOOTSTRAP_ENABLED: process.env.ADMIN_BOOTSTRAP_ENABLED,
    NODE_ENV: process.env.NODE_ENV,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GROQ_API_KEY: process.env.GROQ_API_KEY,
    AI_PRIMARY_PROVIDER: process.env.AI_PRIMARY_PROVIDER,
  }
  const originalFetch = globalThis.fetch

  let httpServer
  try {
    await waitForPort(mongoPort)
    process.env.JWT_SECRET = 'integration-test-secret-0123456789abcdef'
    process.env.UPLOAD_DIR = uploadDir
    process.env.ADMIN_EMAIL = ''
    process.env.ADMIN_PASSWORD = ''
    process.env.ADMIN_BOOTSTRAP_ENABLED = 'true'
    process.env.NODE_ENV = 'development'
    process.env.GEMINI_API_KEY = ''
    process.env.GROQ_API_KEY = ''

    await mongoose.connect(`mongodb://127.0.0.1:${mongoPort}/syllabus-test`)
    await ensureConfiguredAdmin()

    const app = createApp({ initialDatabaseStatus: 'connected' })
    app.locals.databaseReady = true
    httpServer = await new Promise((resolve) => {
      const server = app.listen(0, '127.0.0.1', () => resolve(server))
    })
    const { port: apiPort } = httpServer.address()
    const baseUrl = `http://127.0.0.1:${apiPort}`

    const student = createCookieClient(baseUrl)
    const admin = createCookieClient(baseUrl)

    // 1. Health & Auth
    app.locals.databaseReady = false
    app.locals.databaseStatus = 'connecting'
    const notReady = await student('/api/health/ready')
    assert.equal(notReady.status, 503)
    assert.deepEqual(notReady.data, { status: 'not-ready', database: 'connecting' })
    app.locals.databaseReady = true
    app.locals.databaseStatus = 'connected'

    const health = await student('/api/health')
    assert.equal(health.status, 200)
    assert.equal(health.data.database, 'connected')

    const ready = await student('/api/health/ready')
    assert.equal(ready.status, 200)
    assert.deepEqual(ready.data, { status: 'ready', database: 'connected' })

    const mismatchedPassword = await student('/api/auth/register', {
      method: 'POST',
      json: { name: 'Alex Student', email: 'alex@test.edu', password: 'Password123!', confirmPassword: 'Password456!' },
    })
    assert.equal(mismatchedPassword.status, 400)

    const adminRoleSelection = await admin('/api/auth/register', {
      method: 'POST',
      json: { name: 'Syllabus Planner Admin', email: 'admin@test.edu', password: 'AdminPassword123!', confirmPassword: 'AdminPassword123!', role: 'admin' },
    })
    assert.equal(adminRoleSelection.status, 201)
    assert.equal(adminRoleSelection.data.user.role, 'admin')

    const secondDevelopmentAdmin = await student('/api/auth/register', {
      method: 'POST',
      json: { name: 'Second Admin', email: 'second-admin@test.edu', password: 'Password123!', confirmPassword: 'Password123!', role: 'admin' },
    })
    assert.equal(secondDevelopmentAdmin.status, 409)

    process.env.NODE_ENV = 'production'
    const productionAdminBootstrap = await student('/api/auth/register', {
      method: 'POST',
      json: { name: 'Second Admin', email: 'second-admin@test.edu', password: 'Password123!', confirmPassword: 'Password123!', role: 'admin' },
    })
    assert.equal(productionAdminBootstrap.status, 503)

    process.env.NODE_ENV = 'development'
    process.env.ADMIN_EMAIL = 'admin@test.edu'
    process.env.ADMIN_PASSWORD = 'AdminPassword123!'
    await ensureConfiguredAdmin()

    const publicAdminRegistration = await student('/api/auth/register', {
      method: 'POST',
      json: { name: 'Public Admin', email: 'public-admin@test.edu', password: 'Password123!', confirmPassword: 'Password123!', role: 'admin' },
    })
    assert.equal(publicAdminRegistration.status, 401)

    const invalidAdminSelection = await student('/api/auth/register', {
      method: 'POST',
      json: { email: 'admin@test.edu', password: 'WrongPassword123!', role: 'admin' },
    })
    assert.equal(invalidAdminSelection.status, 401)

    const reg = await student('/api/auth/register', {
      method: 'POST',
      json: { name: 'Alex Student', email: 'alex@test.edu', password: 'Password123!', confirmPassword: 'Password123!', role: 'student' },
    })
    assert.equal(reg.status, 201)
    assert.equal(reg.data.user.role, 'student')

    const adminLogin = await admin('/api/auth/login', {
      method: 'POST',
      json: { email: 'admin@test.edu', password: 'AdminPassword123!' },
    })
    assert.equal(adminLogin.status, 200)
    assert.equal(adminLogin.data.user.role, 'admin')

    // 1b. Admin creates an Institution, and Student updates course + links institutionCode
    const instRes = await admin('/api/admin/institutions', {
      method: 'POST',
      json: { name: 'Test Institute of Tech', code: 'TIT-CS', description: 'CS Dept' },
    })
    assert.equal(instRes.status, 201)
    assert.equal(instRes.data.institution.code, 'TIT-CS')

    const updateProfile = await student('/api/auth/me', {
      method: 'PATCH',
      json: { course: 'B.Tech CSE', institutionCode: 'TIT-CS' },
    })
    assert.equal(updateProfile.status, 200)
    assert.equal(updateProfile.data.user.course, 'B.Tech CSE')
    assert.equal(updateProfile.data.user.institution.code, 'TIT-CS')

    const pwdChange = await student('/api/auth/change-password', {
      method: 'POST',
      json: { currentPassword: 'Password123!', newPassword: 'Password456!' },
    })
    assert.equal(pwdChange.status, 200)

    // 2. Role Separation
    const adminCreateAttempt = await admin('/api/syllabi', {
      method: 'POST',
      json: { title: 'Should Be Blocked' },
    })
    assert.equal(adminCreateAttempt.status, 403)
    const adminListSyllabiAttempt = await admin('/api/syllabi')
    assert.equal(adminListSyllabiAttempt.status, 403)
    const adminVivaAttempt = await admin('/api/ai/viva', {
      method: 'POST',
      json: { syllabusId: '000000000000000000000000' },
    })
    assert.equal(adminVivaAttempt.status, 403)
    const adminBillingAttempt = await admin('/api/billing/plans')
    assert.equal(adminBillingAttempt.status, 403)
    const adminStudentProfileAttempt = await admin('/api/auth/me', {
      method: 'PATCH',
      json: { course: 'Should not be editable', dailyStudyHours: 16 },
    })
    assert.equal(adminStudentProfileAttempt.status, 400)

    const studentAdminAttempt = await student('/api/admin/overview')
    assert.equal(studentAdminAttempt.status, 403)

    // 3. Syllabus CRUD & examDate clear fix
    const futureDate = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10)
    const createSyl = await student('/api/syllabi', {
      method: 'POST',
      json: { title: 'DBMS Semester 4', institution: 'Test Univ', examDate: `${futureDate}T00:00:00.000Z`, description: 'Core DBMS' },
    })
    assert.equal(createSyl.status, 201)
    const syllabusId = createSyl.data.syllabus._id

    const clearDate = await student(`/api/syllabi/${syllabusId}`, {
      method: 'PATCH',
      json: { examDate: '' },
    })
    assert.equal(clearDate.status, 200)
    assert.equal(clearDate.data.syllabus.examDate, undefined)

    const restoreDate = await student(`/api/syllabi/${syllabusId}`, {
      method: 'PATCH',
      json: { examDate: `${futureDate}T00:00:00.000Z` },
    })
    assert.equal(restoreDate.status, 200)
    assert.ok(restoreDate.data.syllabus.examDate)

    // 4. Topic CRUD & in-progress sync fix
    const t1Res = await student(`/api/syllabi/${syllabusId}/topics`, {
      method: 'POST',
      json: { subject: 'DBMS', unit: 'Unit 1', name: 'Normalization and BCNF', priority: 'medium', difficulty: 'hard', estimatedMinutes: 120, marks: 12 },
    })
    assert.equal(t1Res.status, 201)
    const t1 = t1Res.data.topic

    const t2Res = await student(`/api/syllabi/${syllabusId}/topics`, {
      method: 'POST',
      json: { subject: 'DBMS', unit: 'Unit 2', name: 'ER Diagrams', priority: 'medium', difficulty: 'easy', estimatedMinutes: 60, marks: 4 },
    })
    assert.equal(t2Res.status, 201)
    const t2 = t2Res.data.topic

    const inProg = await student(`/api/syllabi/${syllabusId}/topics/${t1._id}`, {
      method: 'PATCH',
      json: { status: 'in-progress' },
    })
    assert.equal(inProg.status, 200)
    assert.equal(inProg.data.topic.status, 'in-progress')
    assert.equal(inProg.data.topic.completion, 50)

    // 5. Upload 6 past papers -> verify OCR extraction & latest-5 retention rule
    const pngBuffer = makeTestPngBuffer(['1. Explain Normalization and BCNF (10 marks)', '2. Define ACID properties (5 marks)'])
    for (const year of [2025, 2021, 2022, 2023, 2024, 2020]) {
      const form = new FormData()
      form.append('title', `DBMS ${year}`)
      form.append('subject', 'DBMS')
      form.append('year', String(year))
      form.append('document', new Blob([pngBuffer], { type: 'image/png' }), `dbms-${year}.png`)
      const uploadRes = await student(`/api/documents/syllabi/${syllabusId}/papers`, { method: 'POST', body: form })
      assert.equal(uploadRes.status, 201, JSON.stringify(uploadRes.data))
      if (year === 2020) assert.equal(uploadRes.data.removedOldest.length, 1)
    }

    const sylDetail = await student(`/api/syllabi/${syllabusId}`)
    assert.equal(sylDetail.status, 200)
    assert.equal(sylDetail.data.papers.length, 5)
    assert.deepEqual(sylDetail.data.papers.map((p) => p.year).sort(), [2020, 2021, 2022, 2023, 2024])
    assert.equal((await fs.readdir(uploadDir)).length, 5)

    // 6. Manual question CRUD & auto-map on latest paper
    const latestPaperId = sylDetail.data.papers[0]._id
    const addQ = await student(`/api/documents/papers/${latestPaperId}/questions`, {
      method: 'POST',
      json: { number: '9', text: 'Explain BCNF decomposition with an example.', marks: 10, type: 'descriptive', topicIds: [t1._id] },
    })
    assert.equal(addQ.status, 201)
    const addedQ = addQ.data.paper.questions.at(-1)
    assert.equal(addedQ.marks, 10)

    const editQ = await student(`/api/documents/papers/${latestPaperId}/questions/${addedQ._id}`, {
      method: 'PATCH',
      json: { marks: 12 },
    })
    assert.equal(editQ.status, 200)

    // Map a second paper question to t1 so frequency=2
    const secondPaperId = sylDetail.data.papers[1]._id
    const addQ2 = await student(`/api/documents/papers/${secondPaperId}/questions`, {
      method: 'POST',
      json: { number: '3', text: 'Why is BCNF normalization lossless?', marks: 8, type: 'descriptive', topicIds: [t1._id] },
    })
    assert.equal(addQ2.status, 201)

    const autoMapRes = await student(`/api/documents/papers/${latestPaperId}/auto-map`, { method: 'POST' })
    assert.equal(autoMapRes.status, 200)

    // 7. Auto-prioritize & deterministic study estimate + deterministic schedule
    const autoPrioritize = await student(`/api/syllabi/${syllabusId}/auto-prioritize`, { method: 'POST', json: {} })
    assert.equal(autoPrioritize.status, 200)
    assert.ok(autoPrioritize.data.updatedCount >= 1)

    const estimate = await student(`/api/syllabi/${syllabusId}/study-estimate`)
    assert.equal(estimate.status, 200)
    assert.equal(estimate.data.remainingMinutes, 120)
    assert.equal(estimate.data.nextTopic.id, t1._id)

    const detPlan = await student(`/api/syllabi/${syllabusId}/study-plan/deterministic`, {
      method: 'POST',
      json: { availableHours: 3 },
    })
    assert.equal(detPlan.status, 201)
    assert.ok(detPlan.data.plan.tasks.length >= 2)

    const firstTaskId = detPlan.data.plan.tasks[0]._id
    const completeTask = await student(`/api/ai/study-plan/${detPlan.data.plan._id}/tasks/${firstTaskId}`, {
      method: 'PATCH',
      json: { completed: true },
    })
    assert.equal(completeTask.status, 200)

    // 8. Admin overview, filtering, evidence inspection, and topic categorization
    const adminOverview = await admin('/api/admin/overview')
    assert.equal(adminOverview.status, 200)
    assert.equal(adminOverview.data.overview.students, 1)
    assert.equal(adminOverview.data.overview.papers, 5)

    const adminTopics = await admin('/api/admin/topics?search=BCNF')
    assert.equal(adminTopics.status, 200)
    assert.equal(adminTopics.data.topics.length, 1)
    assert.equal(adminTopics.data.topics[0].historicalFrequency, 2)
    assert.ok(adminTopics.data.topics[0].evidenceQuestions.length >= 2)

    const adminCategorize = await admin(`/api/admin/topics/${t2._id}`, {
      method: 'PATCH',
      json: { priority: 'important' },
    })
    assert.equal(adminCategorize.status, 200)
    assert.equal(adminCategorize.data.topic.categorizedBy.name, 'Syllabus Planner Admin')
    const studentSeesCategory = await student(`/api/syllabi/${syllabusId}`)
    assert.equal(studentSeesCategory.data.topics.find((topic) => topic._id === t2._id).priority, 'important')

    // Auto-prioritize respects admin categorization by default
    const rePrioritize = await student(`/api/syllabi/${syllabusId}/auto-prioritize`, { method: 'POST', json: {} })
    assert.equal(rePrioritize.status, 200)
    assert.equal(rePrioritize.data.skippedAdminCount, 1)

    // 9. AI endpoints with mocked Groq Chat Completions API
    process.env.GROQ_API_KEY = 'gsk_mock_groq_key'
    process.env.AI_PRIMARY_PROVIDER = 'groq'
    globalThis.fetch = async (url, options) => {
      if (typeof url === 'string' && url.startsWith(baseUrl)) return originalFetch(url, options)
      const body = JSON.parse(options.body)
      const prompt = body.messages?.[1]?.content || ''
      let payload
      if (prompt.includes('Return JSON {"response"')) {
        payload = { response: 'BCNF removes partial and transitive anomalies caused by non-superkey determinants.', sources: [`DBMS 2024 (2024)`] }
      } else if (prompt.includes('spoken-exam questions')) {
        payload = {
          questions: [
            { topicId: t1._id, prompt: 'Explain the main purpose of BCNF.', answerKey: 'Every determinant of a non-trivial dependency must be a superkey.', marks: 5 },
            { topicId: t2._id, prompt: 'Describe a useful property of ER diagrams.', answerKey: 'They model entities, relationships, and constraints.', marks: 5 },
          ],
        }
      } else if (prompt.includes("Evaluate a student's spoken-exam response")) {
        payload = { awardedMarks: 4, feedback: 'You explained the central idea correctly; add one more detail.' }
      } else if (prompt.includes('Create exactly 2 relevant questions')) {
        payload = {
          questions: [
            {
              topicId: t1._id,
              type: 'multiple-choice',
              difficulty: 'medium',
              prompt: 'Which normal form requires every determinant to be a superkey?',
              choices: ['1NF', '2NF', '3NF', 'BCNF'],
              answer: 'D',
              marks: 2,
              explanation: 'BCNF strengthens 3NF by requiring every non-trivial determinant to be a superkey.',
            },
            {
              topicId: t1._id,
              type: 'short-answer',
              difficulty: 'medium',
              prompt: 'Why is lossless join decomposition essential?',
              choices: [],
              answer: 'To reconstruct the original relation without spurious tuples.',
              marks: 4,
              explanation: 'Lossless decomposition prevents false rows when joining decomposed tables.',
            },
          ],
        }
      } else if (prompt.includes('Evaluate written student responses')) {
        payload = { evaluations: [{ index: 0, marks: 3.5, feedback: 'Correctly mentioned no spurious tuples.' }] }
      } else {
        payload = { tasks: [{ topicId: t1._id, title: 'Deep review BCNF', date: futureDate, durationMinutes: 60, kind: 'study' }] }
      }
      return new Response(JSON.stringify({
        choices: [{ message: { content: JSON.stringify(payload) } }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }

    const removedPredictionEndpoints = await Promise.all([
      student('/api/ai/predict', { method: 'POST', json: { syllabusId } }),
      student(`/api/ai/predictions/${syllabusId}`),
      student(`/api/ai/predictions/${syllabusId}/apply-priorities`, { method: 'POST', json: {} }),
    ])
    for (const response of removedPredictionEndpoints) assert.equal(response.status, 404)

    const tutorRes = await student('/api/ai/tutor', { method: 'POST', json: { syllabusId, message: 'Explain BCNF simply' } })
    assert.equal(tutorRes.status, 200)
    assert.equal(tutorRes.data.grounded, true)

    for (let index = 0; index < 25; index += 1) {
      const tutorHistory = await student(`/api/ai/tutor/${syllabusId}`)
      assert.equal(tutorHistory.status, 200)
    }

    const quizRes = await student('/api/ai/quiz', { method: 'POST', json: { syllabusId, count: 2, difficulty: 'medium' } })
    assert.equal(quizRes.status, 201)
    assert.equal(quizRes.data.questions.length, 2)

    const submitRes = await student(`/api/ai/quiz/${quizRes.data.attemptId}/submit`, {
      method: 'POST',
      json: { answers: ['BCNF', 'To avoid spurious tuples on join'] },
    })
    assert.equal(submitRes.status, 200)
    assert.equal(submitRes.data.result.score, 5.5)

    const quizzesList = await student(`/api/ai/quizzes/${syllabusId}`)
    assert.equal(quizzesList.status, 200)
    assert.equal(quizzesList.data.attempts.length, 1)

    const aiPlanRes = await student('/api/ai/study-plan', { method: 'POST', json: { syllabusId, availableHours: 3 } })
    assert.equal(aiPlanRes.status, 201)
    assert.ok(aiPlanRes.data.plan.tasks.length >= 2) // preserved completed task + new task

    const analyticsRes = await student(`/api/ai/analytics/${syllabusId}`)
    assert.equal(analyticsRes.status, 200)
    assert.equal(analyticsRes.data.summary.studySessions, 1)
    assert.equal(analyticsRes.data.summary.quizAttempts, 1)
    assert.ok(analyticsRes.data.progressHistory.length >= 2)

    const vivaRes = await student('/api/ai/viva', {
      method: 'POST',
      json: { syllabusId, count: 2 },
    })
    assert.equal(vivaRes.status, 201)
    assert.equal(vivaRes.data.attempt.questions.length, 2)
    assert.equal('answerKey' in vivaRes.data.attempt.questions[0], false)
    const vivaId = vivaRes.data.attempt.id
    const vivaAnswer1 = await student(`/api/ai/viva/${vivaId}/answer`, {
      method: 'POST',
      json: { answer: 'BCNF ensures determinants are superkeys.' },
    })
    assert.equal(vivaAnswer1.status, 200)
    assert.equal(vivaAnswer1.data.nextQuestion.prompt, 'Describe a useful property of ER diagrams.')
    const vivaAnswer2 = await student(`/api/ai/viva/${vivaId}/answer`, {
      method: 'POST',
      json: { answer: 'ER diagrams represent entities and their relationships.' },
    })
    assert.equal(vivaAnswer2.status, 200)
    assert.ok(vivaAnswer2.data.attempt.completedAt)
    assert.equal(vivaAnswer2.data.attempt.score, 8)
    const vivaHistory = await student(`/api/ai/vivas/${syllabusId}`)
    assert.equal(vivaHistory.status, 200)
    assert.equal(vivaHistory.data.attempts[0].answeredCount, 2)
    const vivaResult = await student(`/api/ai/viva/${vivaId}`)
    assert.equal(vivaResult.status, 200)
    assert.equal('answerKey' in vivaResult.data.attempt.questions[0], false)

    // 10. Custom planner task CRUD
    const addTaskRes = await student(`/api/ai/study-plan/${syllabusId}/tasks`, {
      method: 'POST',
      json: { topicId: t1._id, title: 'Custom past paper sprint', date: futureDate, durationMinutes: 45, kind: 'practice' },
    })
    assert.equal(addTaskRes.status, 201)
    const customTask = addTaskRes.data.plan.tasks.find((t) => t.title === 'Custom past paper sprint')
    assert.ok(customTask)

    const editTaskRes = await student(`/api/ai/study-plan/${addTaskRes.data.plan._id}/tasks/${customTask._id}`, {
      method: 'PATCH',
      json: { title: 'Updated sprint', durationMinutes: 50 },
    })
    assert.equal(editTaskRes.status, 200)

    const delTaskRes = await student(`/api/ai/study-plan/${addTaskRes.data.plan._id}/tasks/${customTask._id}`, {
      method: 'DELETE',
    })
    assert.equal(delTaskRes.status, 200)

    // 11. Individual Progress Report JSON & CSV export
    const reportJson = await student(`/api/syllabi/${syllabusId}/report`)
    assert.equal(reportJson.status, 200)
    assert.equal(reportJson.data.student.course, 'B.Tech CSE')
    assert.ok(reportJson.data.topics.length === 2)
    assert.ok(reportJson.data.progressHistory.length >= 2)

    const reportCsv = await student(`/api/syllabi/${syllabusId}/report.csv`)
    assert.equal(reportCsv.status, 200)
    assert.match(String(reportCsv.data), /Normalization and BCNF/)

    // 12. Admin Categories, TopicCategorization Audit Log, and Cohort Performance Monitoring
    const catsRes = await admin('/api/admin/categories')
    assert.equal(catsRes.status, 200)
    assert.equal(catsRes.data.categories.length, 4)

    const updateCatRes = await admin('/api/admin/categories/important', {
      method: 'PATCH',
      json: { label: 'Important (High Weightage)' },
    })
    assert.equal(updateCatRes.status, 200)
    assert.equal(updateCatRes.data.category.label, 'Important (High Weightage)')

    const historyRes = await admin(`/api/admin/topics/${t2._id}/history`)
    assert.equal(historyRes.status, 200)
    assert.ok(historyRes.data.history.length >= 1)
    assert.equal(historyRes.data.history[0].adminName, 'Syllabus Planner Admin')

    const perfRes = await admin('/api/admin/performance')
    assert.equal(perfRes.status, 200)
    assert.equal(perfRes.data.cohorts.length, 1)
    assert.equal(perfRes.data.cohorts[0].course, 'B.Tech CSE')
    assert.equal(perfRes.data.cohorts[0].institutionCode, 'TIT-CS')

    // 13. Billing plans & Stripe checkout config check
    const plansRes = await student('/api/billing/plans')
    assert.equal(plansRes.status, 200)
    assert.equal(plansRes.data.plans.length, 2)
    const checkoutUnconfigured = await student('/api/billing/checkout', { method: 'POST', json: { planId: 'pro' } })
    assert.equal(checkoutUnconfigured.status, 503)

    // 14. Python OOP CLI end-to-end test against test server
    const cliHome = path.join(tempRoot, 'cli-home')
    await fs.mkdir(cliHome, { recursive: true })
    const cliEnv = { ...process.env, HOME: cliHome }
    const cliLogin = await execFileAsync('python3', [
      'app.py', '--api-url', `${baseUrl}/api`, 'login', '--email', 'alex@test.edu', '--password', 'Password456!',
    ], { cwd: projectRoot, env: cliEnv })
    assert.match(cliLogin.stdout, /Alex Student/)

    const cliRecommend = await execFileAsync('python3', [
      'app.py', '--api-url', `${baseUrl}/api`, 'recommend_next', '--syllabus-id', syllabusId,
    ], { cwd: projectRoot, env: cliEnv })
    const recParsed = JSON.parse(cliRecommend.stdout)
    assert.equal(recParsed.nextTopic.id, t1._id)

    const otherStudent = createCookieClient(baseUrl)
    const otherRegistration = await otherStudent('/api/auth/register', {
      method: 'POST',
      json: { name: 'Other Student', email: 'other@test.edu', password: 'Password123!', confirmPassword: 'Password123!', role: 'student' },
    })
    assert.equal(otherRegistration.status, 201)
    assert.equal((await otherStudent(`/api/syllabi/${syllabusId}`)).status, 404)
    assert.equal((await otherStudent(`/api/documents/papers/${latestPaperId}`)).status, 404)
    assert.equal((await otherStudent(`/api/ai/viva/${vivaId}`)).status, 404)
    assert.equal((await otherStudent(`/api/ai/vivas/${syllabusId}`)).status, 404)
    assert.equal((await otherStudent('/api/admin/overview')).status, 403)

    assert.equal((await student('/api/auth/logout', { method: 'POST' })).status, 204)
    assert.equal((await student('/api/auth/me')).status, 401)
    const relogin = await student('/api/auth/login', {
      method: 'POST',
      json: { email: 'alex@test.edu', password: 'Password456!' },
    })
    assert.equal(relogin.status, 200)
    assert.equal((await student('/api/auth/me')).data.user.email, 'alex@test.edu')
  } finally {
    globalThis.fetch = originalFetch
    if (httpServer) await new Promise((resolve) => httpServer.close(resolve))
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect()
    mongod.kill('SIGTERM')
    await new Promise((resolve) => mongod.once('exit', resolve))
    await fs.rm(tempRoot, { recursive: true, force: true })
    for (const [key, value] of Object.entries(envBackup)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
})
