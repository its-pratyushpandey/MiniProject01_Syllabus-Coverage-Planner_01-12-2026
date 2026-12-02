import { Router } from 'express'
import { z } from 'zod'
import Syllabus from '../models/Syllabus.js'
import Topic from '../models/Topic.js'
import PastPaper from '../models/PastPaper.js'
import StudyPlan from '../models/StudyPlan.js'
import QuizAttempt from '../models/QuizAttempt.js'
import SourceDocument from '../models/SourceDocument.js'
import ChatMessage from '../models/ChatMessage.js'
import StudySession from '../models/StudySession.js'
import RevisionSchedule from '../models/RevisionSchedule.js'
import AnalysisResult from '../models/AnalysisResult.js'
import User from '../models/User.js'
import Institution from '../models/Institution.js'
import ProgressLog from '../models/ProgressLog.js'
import TopicCategorization from '../models/TopicCategorization.js'
import VivaAttempt from '../models/VivaAttempt.js'
import { authenticate, requireStudent } from '../middleware/auth.js'
import { removeStoredFile } from '../services/documents.js'
import {
  buildDeterministicStudyTasks,
  categorizeTopicsByEvidence,
  collectTopicEvidence,
  completionPercent,
  estimateStudySummary,
  recommendNextTopic,
} from '../services/planning.js'

const router = Router()
const syllabusInput = z.object({
  title: z.string().trim().min(2).max(120),
  institution: z.string().trim().max(120).optional(),
  institutionCode: z.string().trim().max(32).optional(),
  description: z.string().trim().max(1000).optional(),
  examDate: z.string().datetime().nullable().optional().or(z.literal('')),
}).strict()

function csvCell(value) {
  const str = String(value ?? '')
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str
}

router.use(authenticate, requireStudent)

router.get('/', async (req, res) => {
  const syllabi = await Syllabus.find({ owner: req.user.id }).sort({ updatedAt: -1 }).lean()
  const ids = syllabi.map((item) => item._id)
  const [topics, papers] = await Promise.all([
    Topic.aggregate([
      { $match: { syllabus: { $in: ids } } },
      { $group: {
        _id: '$syllabus',
        total: { $sum: 1 },
        complete: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
        averageCompletion: { $avg: '$completion' },
      } },
    ]),
    PastPaper.aggregate([{ $match: { syllabus: { $in: ids } } }, { $group: { _id: '$syllabus', count: { $sum: 1 } } }]),
  ])
  const progress = new Map(topics.map((row) => [row._id.toString(), row]))
  const paperCount = new Map(papers.map((row) => [row._id.toString(), row.count]))
  res.json({ syllabi: syllabi.map((item) => {
    const row = progress.get(item._id.toString())
    return { ...item, topicCount: row?.total || 0, progress: row?.total ? Math.round(row.averageCompletion || 0) : 0, paperCount: paperCount.get(item._id.toString()) || 0 }
  }) })
})

router.post('/', async (req, res) => {
  const input = syllabusInput.parse(req.body)
  let institutionId = null
  let institutionName = input.institution || ''
  if (input.institutionCode) {
    const inst = await Institution.findOne({ code: input.institutionCode.toUpperCase() }).select('_id name').lean()
    if (!inst) return res.status(404).json({ error: `No institution found with code "${input.institutionCode.toUpperCase()}".` })
    institutionId = inst._id
    if (!institutionName) institutionName = inst.name
  } else {
    const user = await User.findById(req.user.id).select('institutionId').lean()
    if (user?.institutionId) {
      const inst = await Institution.findById(user.institutionId).select('_id name').lean()
      if (inst) {
        institutionId = inst._id
        if (!institutionName) institutionName = inst.name
      }
    }
  }
  const { institutionCode: _code, ...rest } = input
  const syllabus = await Syllabus.create({
    ...rest,
    institution: institutionName,
    institutionId,
    examDate: input.examDate || undefined,
    owner: req.user.id,
  })
  res.status(201).json({ syllabus })
})

router.get('/:id', async (req, res) => {
  const syllabus = await Syllabus.findOne({ _id: req.params.id, owner: req.user.id }).lean()
  if (!syllabus) return res.status(404).json({ error: 'Syllabus not found.' })
  const [topics, papers] = await Promise.all([
    Topic.find({ syllabus: syllabus._id, owner: req.user.id }).populate('categorizedBy', 'name').sort({ subject: 1, unit: 1, name: 1 }).lean(),
    PastPaper.find({ syllabus: syllabus._id, owner: req.user.id }).select('-extractedText').sort({ year: -1, createdAt: -1 }).lean(),
  ])
  const evidence = collectTopicEvidence(papers)
  res.json({
    syllabus,
    topics: topics.map((topic) => ({
      ...topic,
      historicalFrequency: evidence.get(topic._id.toString())?.frequency || 0,
      historicalMarks: evidence.get(topic._id.toString())?.marks || 0,
    })),
    papers,
  })
})

router.patch('/:id', async (req, res) => {
  const input = syllabusInput.partial().parse(req.body)
  const { institutionCode, ...rest } = input
  const set = { ...rest }
  const update = {}
  if (institutionCode !== undefined) {
    if (!institutionCode) {
      set.institutionId = null
    } else {
      const inst = await Institution.findOne({ code: institutionCode.toUpperCase() }).select('_id name').lean()
      if (!inst) return res.status(404).json({ error: `No institution found with code "${institutionCode.toUpperCase()}".` })
      set.institutionId = inst._id
      if (set.institution === undefined) set.institution = inst.name
    }
  }
  if (input.examDate === '' || input.examDate === null) {
    delete set.examDate
    update.$unset = { examDate: 1 }
  }
  if (Object.keys(set).length) update.$set = set
  if (!Object.keys(update).length) return res.status(400).json({ error: 'Provide at least one field to update.' })
  const syllabus = await Syllabus.findOneAndUpdate({ _id: req.params.id, owner: req.user.id }, update, { new: true, runValidators: true })
  if (!syllabus) return res.status(404).json({ error: 'Syllabus not found.' })
  res.json({ syllabus })
})

router.delete('/:id', async (req, res) => {
  const syllabus = await Syllabus.findOne({ _id: req.params.id, owner: req.user.id })
  if (!syllabus) return res.status(404).json({ error: 'Syllabus not found.' })
  const papers = await PastPaper.find({ syllabus: syllabus._id, owner: req.user.id }).select('storedName')
  const documents = await SourceDocument.find({ syllabus: syllabus._id, owner: req.user.id }).select('storedName')
  await Promise.all([...papers, ...documents].map((item) => removeStoredFile(item.storedName)))
  await Promise.all([
    Syllabus.deleteOne({ _id: syllabus._id }),
    Topic.deleteMany({ syllabus: syllabus._id, owner: req.user.id }),
    PastPaper.deleteMany({ syllabus: syllabus._id, owner: req.user.id }),
    SourceDocument.deleteMany({ syllabus: syllabus._id, owner: req.user.id }),
    StudyPlan.deleteMany({ syllabus: syllabus._id, owner: req.user.id }),
    StudySession.deleteMany({ syllabus: syllabus._id, owner: req.user.id }),
    QuizAttempt.deleteMany({ syllabus: syllabus._id, owner: req.user.id }),
    ChatMessage.deleteMany({ syllabus: syllabus._id, owner: req.user.id }),
    RevisionSchedule.deleteMany({ syllabus: syllabus._id, owner: req.user.id }),
    AnalysisResult.deleteMany({ syllabus: syllabus._id, owner: req.user.id }),
    ProgressLog.deleteMany({ syllabus: syllabus._id, owner: req.user.id }),
    VivaAttempt.deleteMany({ syllabus: syllabus._id, owner: req.user.id }),
    TopicCategorization.deleteMany({ syllabus: syllabus._id }),
  ])
  res.status(204).end()
})

router.post('/:id/topics', async (req, res) => {
  const syllabus = await Syllabus.findOne({ _id: req.params.id, owner: req.user.id }).select('_id')
  if (!syllabus) return res.status(404).json({ error: 'Syllabus not found.' })
  const input = z.object({
    subject: z.string().trim().min(1).max(120),
    unit: z.string().trim().max(120).optional(),
    name: z.string().trim().min(2).max(180),
    difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
    priority: z.enum(['high', 'important', 'medium', 'low']).optional(),
    estimatedMinutes: z.number().int().min(5).max(10000).optional(),
    marks: z.number().min(0).optional(),
  }).strict().parse(req.body)
  const topic = await Topic.create({ ...input, syllabus: syllabus._id, owner: req.user.id, source: 'manual' })
  await ProgressLog.create({
    owner: req.user.id,
    syllabus: syllabus._id,
    topic: topic._id,
    completionPercent: topic.completion,
    status: topic.status,
    note: 'Topic created',
  })
  res.status(201).json({ topic })
})

router.patch('/:id/topics/:topicId', async (req, res) => {
  const input = z.object({
    subject: z.string().trim().min(1).max(120).optional(),
    unit: z.string().trim().max(120).optional(),
    name: z.string().trim().min(2).max(180).optional(),
    difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
    priority: z.enum(['high', 'important', 'medium', 'low']).optional(),
    status: z.enum(['pending', 'in-progress', 'completed']).optional(),
    completion: z.number().min(0).max(100).optional(),
    estimatedMinutes: z.number().int().min(5).max(10000).optional(),
    marks: z.number().min(0).optional(),
  }).strict().parse(req.body)
  const existing = await Topic.findOne({ _id: req.params.topicId, syllabus: req.params.id, owner: req.user.id })
  if (!existing) return res.status(404).json({ error: 'Topic not found.' })
  const values = { ...input }
  if (values.priority !== undefined) values.categorizedBy = null
  if (values.completion !== undefined) {
    values.status = values.completion === 100 ? 'completed' : values.completion === 0 ? 'pending' : 'in-progress'
  } else if (values.status === 'completed') {
    values.completion = 100
  } else if (values.status === 'pending') {
    values.completion = 0
  } else if (values.status === 'in-progress') {
    values.completion = existing.completion > 0 && existing.completion < 100 ? existing.completion : 50
  }
  const topic = await Topic.findOneAndUpdate(
    { _id: req.params.topicId, syllabus: req.params.id, owner: req.user.id },
    { $set: values },
    { new: true, runValidators: true },
  ).populate('categorizedBy', 'name')
  if (topic && (topic.completion !== existing.completion || topic.status !== existing.status)) {
    await ProgressLog.create({
      owner: req.user.id,
      syllabus: req.params.id,
      topic: topic._id,
      completionPercent: topic.completion,
      status: topic.status,
      note: `Updated from ${existing.completion}% (${existing.status}) to ${topic.completion}% (${topic.status})`,
    })
  }
  res.json({ topic })
})

router.post('/:id/auto-prioritize', async (req, res) => {
  const input = z.object({ overrideAdmin: z.boolean().default(false) }).parse(req.body || {})
  const syllabus = await Syllabus.findOne({ _id: req.params.id, owner: req.user.id }).select('_id').lean()
  if (!syllabus) return res.status(404).json({ error: 'Syllabus not found.' })
  const [topics, papers] = await Promise.all([
    Topic.find({ syllabus: syllabus._id, owner: req.user.id }).lean(),
    PastPaper.find({ syllabus: syllabus._id, owner: req.user.id }).sort({ year: -1, createdAt: -1 }).limit(5).lean(),
  ])
  if (!topics.length) return res.status(422).json({ error: 'Add topics to this syllabus before categorizing.' })
  const evidence = collectTopicEvidence(papers)
  const categorized = categorizeTopicsByEvidence(topics, evidence)
  let updatedCount = 0
  let skippedAdminCount = 0
  for (const item of categorized) {
    const original = topics.find((topic) => topic._id.toString() === item.topicId)
    if (original?.categorizedBy && !input.overrideAdmin) {
      skippedAdminCount += 1
      continue
    }
    if (original?.priority !== item.priority || (input.overrideAdmin && original?.categorizedBy)) {
      await Topic.updateOne(
        { _id: item.topicId, owner: req.user.id, syllabus: syllabus._id },
        { $set: { priority: item.priority, categorizedBy: null } },
      )
      updatedCount += 1
    }
  }
  res.json({ updatedCount, skippedAdminCount, breakdown: categorized })
})

router.get('/:id/study-estimate', async (req, res) => {
  const syllabus = await Syllabus.findOne({ _id: req.params.id, owner: req.user.id }).lean()
  if (!syllabus) return res.status(404).json({ error: 'Syllabus not found.' })
  const [topics, papers, attempts, user] = await Promise.all([
    Topic.find({ syllabus: syllabus._id, owner: req.user.id }).lean(),
    PastPaper.find({ syllabus: syllabus._id, owner: req.user.id }).sort({ year: -1, createdAt: -1 }).limit(5).lean(),
    QuizAttempt.find({ syllabus: syllabus._id, owner: req.user.id, submittedAt: { $ne: null } }).sort({ submittedAt: -1 }).limit(100).lean(),
    User.findById(req.user.id).select('dailyStudyHours').lean(),
  ])
  const evidence = collectTopicEvidence(papers)
  const quizResults = new Map()
  for (const attempt of attempts) for (const answer of attempt.feedback || []) {
    const key = answer.topicId?.toString()
    if (!key) continue
    const row = quizResults.get(key) || { earned: 0, possible: 0 }
    row.earned += answer.earned || 0
    row.possible += answer.marks || 0
    quizResults.set(key, row)
  }
  const dailyStudyHours = Number(req.query.availableHours) || user?.dailyStudyHours || 3
  const summary = estimateStudySummary(topics, dailyStudyHours, syllabus.examDate, evidence, quizResults)
  const nextTopic = recommendNextTopic(topics, evidence, quizResults)
  res.json({ ...summary, dailyStudyHours, nextTopic })
})

router.post('/:id/study-plan/deterministic', async (req, res) => {
  const input = z.object({ availableHours: z.number().min(0.5).max(16).optional() }).parse(req.body || {})
  const syllabus = await Syllabus.findOne({ _id: req.params.id, owner: req.user.id }).lean()
  if (!syllabus) return res.status(404).json({ error: 'Syllabus not found.' })
  const [topics, papers, attempts, user] = await Promise.all([
    Topic.find({ syllabus: syllabus._id, owner: req.user.id }).lean(),
    PastPaper.find({ syllabus: syllabus._id, owner: req.user.id }).sort({ year: -1, createdAt: -1 }).limit(5).lean(),
    QuizAttempt.find({ syllabus: syllabus._id, owner: req.user.id, submittedAt: { $ne: null } }).sort({ submittedAt: -1 }).limit(100).lean(),
    User.findById(req.user.id).select('dailyStudyHours').lean(),
  ])
  const remaining = topics.filter((topic) => topic.status !== 'completed')
  if (!remaining.length) return res.status(422).json({ error: 'All topics are marked complete. Add or reopen a topic to create a plan.' })
  const today = new Date()
  today.setUTCHours(0, 0, 0, 0)
  const endDate = syllabus.examDate ? new Date(syllabus.examDate) : new Date(Date.now() + 14 * 86400000)
  const endOfExam = new Date(endDate)
  endOfExam.setUTCHours(23, 59, 59, 999)
  if (endOfExam < today) return res.status(422).json({ error: 'The exam date has passed. Update the syllabus date before generating a schedule.' })
  const dailyHours = input.availableHours || user?.dailyStudyHours || 3
  const evidence = collectTopicEvidence(papers)
  const quizResults = new Map()
  for (const attempt of attempts) for (const answer of attempt.feedback || []) {
    const key = answer.topicId?.toString()
    if (!key) continue
    const row = quizResults.get(key) || { earned: 0, possible: 0 }
    row.earned += answer.earned || 0
    row.possible += answer.marks || 0
    quizResults.set(key, row)
  }
  const { tasks, unscheduledCount } = buildDeterministicStudyTasks(topics, { dailyHours, startDate: new Date(), endDate, evidence, quizResults })
  if (!tasks.length) return res.status(422).json({ error: 'Not enough study hours before the exam date to schedule a task. Increase daily study hours or adjust the exam date.' })
  const existing = await StudyPlan.findOne({ owner: req.user.id, syllabus: syllabus._id }).sort({ updatedAt: -1 })
  const completed = existing?.tasks.filter((task) => task.completed).map((task) => task.toObject()) || []
  const plan = await StudyPlan.create({
    owner: req.user.id,
    syllabus: syllabus._id,
    title: 'Rule-based priority schedule',
    tasks: [...completed, ...tasks],
  })
  await plan.populate('tasks.topic', 'name subject')
  const parts = []
  if (completed.length) parts.push('Completed sessions from your previous plan were preserved.')
  if (unscheduledCount) parts.push(`${unscheduledCount} lower-priority block${unscheduledCount === 1 ? '' : 's'} did not fit before the exam date at ${dailyHours}h/day.`)
  res.status(201).json({ plan, notice: parts.join(' ') || null })
})

router.get('/:id/report', async (req, res) => {
  const syllabus = await Syllabus.findOne({ _id: req.params.id, owner: req.user.id }).lean()
  if (!syllabus) return res.status(404).json({ error: 'Syllabus not found.' })
  const [user, topics, papers, attempts, sessions, progressLogs] = await Promise.all([
    User.findById(req.user.id).select('name email course dailyStudyHours').lean(),
    Topic.find({ syllabus: syllabus._id, owner: req.user.id }).populate('categorizedBy', 'name').sort({ subject: 1, unit: 1, name: 1 }).lean(),
    PastPaper.find({ syllabus: syllabus._id, owner: req.user.id }).select('-extractedText').sort({ year: -1, createdAt: -1 }).lean(),
    QuizAttempt.find({ syllabus: syllabus._id, owner: req.user.id, submittedAt: { $ne: null } }).sort({ submittedAt: -1 }).limit(20).lean(),
    StudySession.find({ syllabus: syllabus._id, owner: req.user.id }).sort({ completedAt: -1 }).limit(50).lean(),
    ProgressLog.find({ syllabus: syllabus._id, owner: req.user.id }).populate('topic', 'name subject').sort({ createdAt: -1 }).limit(50).lean(),
  ])
  const evidence = collectTopicEvidence(papers)
  const quizResults = new Map()
  for (const attempt of attempts) for (const answer of attempt.feedback || []) {
    const key = answer.topicId?.toString()
    if (!key) continue
    const row = quizResults.get(key) || { earned: 0, possible: 0 }
    row.earned += answer.earned || 0
    row.possible += answer.marks || 0
    quizResults.set(key, row)
  }
  const estimate = estimateStudySummary(topics, user?.dailyStudyHours || 3, syllabus.examDate, evidence, quizResults)
  const nextTopic = recommendNextTopic(topics, evidence, quizResults)
  res.json({
    generatedAt: new Date().toISOString(),
    student: user,
    syllabus,
    summary: {
      totalTopics: topics.length,
      completedTopics: topics.filter((topic) => topic.status === 'completed').length,
      completionPercent: completionPercent(topics),
      papersCount: papers.length,
      quizAttempts: attempts.length,
      averageScore: attempts.length
        ? Math.round(attempts.reduce((sum, attempt) => sum + attempt.score / Math.max(1, attempt.maxScore) * 100, 0) / attempts.length)
        : null,
      studySessions: sessions.length,
      totalEstimatedMinutes: estimate.totalEstimatedMinutes,
      remainingMinutes: estimate.remainingMinutes,
      estimatedDaysNeeded: estimate.estimatedDaysNeeded,
    },
    nextTopic,
    topics: topics.map((topic) => ({
      ...topic,
      historicalFrequency: evidence.get(topic._id.toString())?.frequency || 0,
      historicalMarks: evidence.get(topic._id.toString())?.marks || 0,
      remainingMinutes: Math.max(0, Math.ceil((topic.estimatedMinutes || 60) * (1 - (topic.completion || 0) / 100))),
    })),
    papers: papers.map((paper) => ({
      id: paper._id,
      title: paper.title || paper.originalName,
      subject: paper.subject,
      year: paper.year,
      questionCount: paper.questions?.length || 0,
    })),
    progressHistory: progressLogs,
  })
})

router.get('/:id/report.csv', async (req, res) => {
  const syllabus = await Syllabus.findOne({ _id: req.params.id, owner: req.user.id }).lean()
  if (!syllabus) return res.status(404).json({ error: 'Syllabus not found.' })
  const [topics, papers] = await Promise.all([
    Topic.find({ syllabus: syllabus._id, owner: req.user.id }).populate('categorizedBy', 'name').sort({ subject: 1, unit: 1, name: 1 }).lean(),
    PastPaper.find({ syllabus: syllabus._id, owner: req.user.id }).sort({ year: -1, createdAt: -1 }).limit(5).lean(),
  ])
  const evidence = collectTopicEvidence(papers)
  const headers = ['Subject', 'Unit', 'Topic', 'Category', 'Difficulty', 'Status', 'Completion %', 'Estimated Min', 'Remaining Min', 'Expected Marks', 'Past Paper Questions', 'Categorized By', 'Last Updated']
  const rows = topics.map((topic) => {
    const ev = evidence.get(topic._id.toString()) || { frequency: 0, marks: 0 }
    const rem = Math.max(0, Math.ceil((topic.estimatedMinutes || 60) * (1 - (topic.completion || 0) / 100)))
    return [
      topic.subject,
      topic.unit || '',
      topic.name,
      topic.priority,
      topic.difficulty,
      topic.status,
      topic.completion,
      topic.estimatedMinutes,
      rem,
      topic.marks,
      ev.frequency,
      topic.categorizedBy?.name || 'Owner / Auto',
      topic.updatedAt ? new Date(topic.updatedAt).toISOString().slice(0, 10) : '',
    ].map(csvCell).join(',')
  })
  const csv = [headers.map(csvCell).join(','), ...rows].join('\n')
  const safeSlug = syllabus.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'syllabus'
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="${safeSlug}-progress-report.csv"`)
  res.send(csv)
})

router.delete('/:id/topics/:topicId', async (req, res) => {
  const deleted = await Topic.findOneAndDelete({ _id: req.params.topicId, syllabus: req.params.id, owner: req.user.id })
  if (!deleted) return res.status(404).json({ error: 'Topic not found.' })
  await Promise.all([
    RevisionSchedule.deleteMany({ topic: deleted._id, owner: req.user.id }),
    ProgressLog.deleteMany({ topic: deleted._id, owner: req.user.id }),
    TopicCategorization.deleteMany({ topic: deleted._id }),
  ])
  res.status(204).end()
})

export default router
