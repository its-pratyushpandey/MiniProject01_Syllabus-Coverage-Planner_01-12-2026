import { Router } from 'express'
import { z } from 'zod'
import { authenticate, requireAdmin } from '../middleware/auth.js'
import User from '../models/User.js'
import Syllabus from '../models/Syllabus.js'
import Topic from '../models/Topic.js'
import PastPaper from '../models/PastPaper.js'
import Institution from '../models/Institution.js'
import Category, { ensureDefaultCategories } from '../models/Category.js'
import TopicCategorization from '../models/TopicCategorization.js'
import QuizAttempt from '../models/QuizAttempt.js'
import StudySession from '../models/StudySession.js'

const router = Router()
router.use(authenticate, requireAdmin)

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

router.get('/overview', async (req, res) => {
  const institutionId = typeof req.query.institutionId === 'string' && req.query.institutionId ? req.query.institutionId : null
  const syllabusFilter = institutionId ? { institutionId } : {}
  const syllabusIds = institutionId
    ? await Syllabus.find(syllabusFilter).distinct('_id')
    : null
  const topicFilter = syllabusIds ? { syllabus: { $in: syllabusIds } } : {}
  const paperFilter = syllabusIds ? { syllabus: { $in: syllabusIds } } : {}
  const studentFilter = institutionId ? { role: 'student', institutionId } : { role: 'student' }

  const [students, syllabi, topics, papers, needsReview, uncategorizedTopics, priorityBuckets, institutionsCount, categorizationCount] = await Promise.all([
    User.countDocuments(studentFilter),
    Syllabus.countDocuments(syllabusFilter),
    Topic.countDocuments(topicFilter),
    PastPaper.countDocuments(paperFilter),
    PastPaper.countDocuments({ ...paperFilter, extractionStatus: 'needs-review' }),
    Topic.countDocuments({ ...topicFilter, categorizedBy: null }),
    Topic.aggregate([...(syllabusIds ? [{ $match: topicFilter }] : []), { $group: { _id: '$priority', count: { $sum: 1 } } }]),
    Institution.countDocuments(),
    TopicCategorization.countDocuments(syllabusIds ? { syllabus: { $in: syllabusIds } } : {}),
  ])
  const categoryCounts = { high: 0, important: 0, medium: 0, low: 0 }
  for (const row of priorityBuckets) {
    if (row._id in categoryCounts) categoryCounts[row._id] = row.count
  }
  res.json({
    overview: {
      students,
      syllabi,
      topics,
      papers,
      needsReview,
      uncategorizedTopics,
      categoryCounts,
      institutionsCount,
      categorizationCount,
    },
  })
})

router.get('/categories', async (_req, res) => {
  const categories = await ensureDefaultCategories()
  res.json({ categories })
})

router.patch('/categories/:key', async (req, res) => {
  const key = z.enum(['high', 'important', 'medium', 'low']).parse(req.params.key)
  const input = z.object({
    label: z.string().trim().min(2).max(60).optional(),
    description: z.string().trim().max(240).optional(),
    weight: z.number().int().min(1).max(10).optional(),
  }).strict().parse(req.body)
  await ensureDefaultCategories()
  const category = await Category.findOneAndUpdate({ key }, { $set: input }, { new: true, runValidators: true }).lean()
  res.json({ category })
})

router.get('/institutions', async (_req, res) => {
  const institutions = await Institution.find().sort({ name: 1 }).lean()
  const counts = await Syllabus.aggregate([
    { $match: { institutionId: { $ne: null } } },
    { $group: { _id: '$institutionId', syllabiCount: { $sum: 1 } } },
  ])
  const countMap = new Map(counts.map((row) => [row._id.toString(), row.syllabiCount]))
  res.json({
    institutions: institutions.map((inst) => ({
      ...inst,
      syllabiCount: countMap.get(inst._id.toString()) || 0,
    })),
  })
})

router.post('/institutions', async (req, res) => {
  const input = z.object({
    name: z.string().trim().min(2).max(120),
    code: z.string().trim().min(2).max(32).regex(/^[A-Za-z0-9_-]+$/, 'Code may only contain letters, numbers, hyphens, and underscores.'),
    description: z.string().trim().max(500).optional().default(''),
  }).strict().parse(req.body)
  const institution = await Institution.create({
    name: input.name,
    code: input.code.toUpperCase(),
    description: input.description,
    createdBy: req.user.id,
  })
  res.status(201).json({ institution })
})

router.delete('/institutions/:id', async (req, res) => {
  const deleted = await Institution.findByIdAndDelete(req.params.id)
  if (!deleted) return res.status(404).json({ error: 'Institution not found.' })
  await Promise.all([
    User.updateMany({ institutionId: deleted._id }, { $set: { institutionId: null } }),
    Syllabus.updateMany({ institutionId: deleted._id }, { $set: { institutionId: null } }),
  ])
  res.status(204).end()
})

router.get('/topics', async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1)
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20))
  const filter = {}
  if (typeof req.query.priority === 'string' && ['high', 'important', 'medium', 'low'].includes(req.query.priority)) {
    filter.priority = req.query.priority
  }
  if (req.query.uncategorized === 'true') {
    filter.categorizedBy = null
  }
  if (typeof req.query.institutionId === 'string' && req.query.institutionId) {
    const syllabusIds = await Syllabus.find({ institutionId: req.query.institutionId }).distinct('_id')
    filter.syllabus = { $in: syllabusIds }
  }
  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    const pattern = new RegExp(escapeRegex(req.query.search.trim().slice(0, 80)), 'i')
    filter.$or = [{ name: pattern }, { subject: pattern }, { unit: pattern }]
  }
  const [topics, total] = await Promise.all([
    Topic.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).populate('syllabus', 'title institution').populate('categorizedBy', 'name').lean(),
    Topic.countDocuments(filter),
  ])
  const topicIds = topics.map((topic) => topic._id)
  const [evidenceRows, auditRows] = await Promise.all([
    topicIds.length ? PastPaper.aggregate([
      { $match: { 'questions.topicIds': { $in: topicIds } } },
      { $unwind: '$questions' },
      { $unwind: '$questions.topicIds' },
      { $match: { 'questions.topicIds': { $in: topicIds } } },
      { $group: {
        _id: '$questions.topicIds',
        frequency: { $sum: 1 },
        marks: { $sum: { $ifNull: ['$questions.marks', 0] } },
        questions: {
          $push: {
            text: '$questions.text',
            marks: { $ifNull: ['$questions.marks', 0] },
            year: '$year',
            paperName: { $ifNull: ['$title', '$originalName'] },
          },
        },
      } },
    ]) : [],
    topicIds.length ? TopicCategorization.find({ topic: { $in: topicIds } }).sort({ createdAt: -1 }).lean() : [],
  ])
  const evidence = new Map(evidenceRows.map((row) => [row._id.toString(), row]))
  const latestAudit = new Map()
  for (const entry of auditRows) {
    const key = entry.topic.toString()
    if (!latestAudit.has(key)) latestAudit.set(key, entry)
  }
  res.json({
    topics: topics.map((topic) => {
      const row = evidence.get(topic._id.toString())
      const audit = latestAudit.get(topic._id.toString())
      return {
        ...topic,
        historicalFrequency: row?.frequency || 0,
        historicalMarks: row?.marks || 0,
        evidenceQuestions: (row?.questions || []).slice(0, 8),
        lastCategorization: audit ? { adminName: audit.adminName, notes: audit.notes, updatedAt: audit.createdAt } : null,
      }
    }),
    page, total, pages: Math.ceil(total / limit),
  })
})

router.get('/topics/:topicId/history', async (req, res) => {
  const history = await TopicCategorization.find({ topic: req.params.topicId }).sort({ createdAt: -1 }).limit(25).lean()
  res.json({ history })
})

router.patch('/topics/:topicId', async (req, res) => {
  const { priority, notes } = z.object({
    priority: z.enum(['high', 'important', 'medium', 'low']),
    notes: z.string().trim().max(400).optional().default(''),
  }).strict().parse(req.body)
  await ensureDefaultCategories()
  const [adminUser, category] = await Promise.all([
    User.findById(req.user.id).select('name').lean(),
    Category.findOne({ key: priority }).select('_id').lean(),
  ])
  const topic = await Topic.findByIdAndUpdate(
    req.params.topicId,
    { $set: { priority, categorizedBy: req.user.id } },
    { new: true, runValidators: true },
  ).populate('syllabus', 'title institution').populate('categorizedBy', 'name').lean()
  if (!topic) return res.status(404).json({ error: 'Topic not found.' })
  await TopicCategorization.create({
    topic: topic._id,
    syllabus: topic.syllabus?._id || topic.syllabus,
    category: category?._id || null,
    priority,
    admin: req.user.id,
    adminName: adminUser?.name || 'Admin',
    notes,
  })
  res.json({ topic })
})

router.get('/performance', async (req, res) => {
  const institutionId = typeof req.query.institutionId === 'string' && req.query.institutionId ? req.query.institutionId : null
  const syllabusFilter = institutionId ? { institutionId } : {}
  const syllabi = await Syllabus.find(syllabusFilter)
    .populate('owner', 'name course')
    .populate('institutionId', 'name code')
    .sort({ updatedAt: -1 })
    .limit(50)
    .lean()
  const ids = syllabi.map((s) => s._id)
  if (!ids.length) return res.json({ cohorts: [], summary: { activeSyllabi: 0, averageCompletion: 0, averageQuizScore: null, totalStudyMinutes: 0 } })

  const [topicStats, quizStats, sessionStats, paperStats] = await Promise.all([
    Topic.aggregate([
      { $match: { syllabus: { $in: ids } } },
      { $group: {
        _id: '$syllabus',
        total: { $sum: 1 },
        completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
        avgCompletion: { $avg: '$completion' },
        highPriorityTotal: { $sum: { $cond: [{ $eq: ['$priority', 'high'] }, 1, 0] } },
        highPriorityDone: { $sum: { $cond: [{ $and: [{ $eq: ['$priority', 'high'] }, { $eq: ['$status', 'completed'] }] }, 1, 0] } },
      } },
    ]),
    QuizAttempt.aggregate([
      { $match: { syllabus: { $in: ids }, submittedAt: { $ne: null }, maxScore: { $gt: 0 } } },
      { $group: {
        _id: '$syllabus',
        attempts: { $sum: 1 },
        avgPercent: { $avg: { $multiply: [{ $divide: ['$score', '$maxScore'] }, 100] } },
      } },
    ]),
    StudySession.aggregate([
      { $match: { syllabus: { $in: ids } } },
      { $group: {
        _id: '$syllabus',
        sessions: { $sum: 1 },
        minutes: { $sum: '$durationMinutes' },
      } },
    ]),
    PastPaper.aggregate([
      { $match: { syllabus: { $in: ids } } },
      { $group: { _id: '$syllabus', papers: { $sum: 1 } } },
    ]),
  ])

  const topicMap = new Map(topicStats.map((r) => [r._id.toString(), r]))
  const quizMap = new Map(quizStats.map((r) => [r._id.toString(), r]))
  const sessionMap = new Map(sessionStats.map((r) => [r._id.toString(), r]))
  const paperMap = new Map(paperStats.map((r) => [r._id.toString(), r]))

  const cohorts = syllabi.map((s) => {
    const key = s._id.toString()
    const t = topicMap.get(key)
    const q = quizMap.get(key)
    const sess = sessionMap.get(key)
    const p = paperMap.get(key)
    return {
      syllabusId: s._id,
      title: s.title,
      studentName: s.owner?.name || 'Student',
      course: s.owner?.course || '',
      institution: s.institutionId?.name || s.institution || '',
      institutionCode: s.institutionId?.code || '',
      topicCount: t?.total || 0,
      completedTopics: t?.completed || 0,
      completionPercent: t?.total ? Math.round(t.avgCompletion || 0) : 0,
      highPriorityDone: t?.highPriorityDone || 0,
      highPriorityTotal: t?.highPriorityTotal || 0,
      quizAttempts: q?.attempts || 0,
      averageQuizScore: q ? Math.round(q.avgPercent) : null,
      studySessions: sess?.sessions || 0,
      studyMinutes: sess?.minutes || 0,
      paperCount: p?.papers || 0,
      updatedAt: s.updatedAt,
    }
  })

  const scoredCohorts = cohorts.filter((c) => c.averageQuizScore !== null)
  res.json({
    cohorts,
    summary: {
      activeSyllabi: cohorts.length,
      averageCompletion: cohorts.length ? Math.round(cohorts.reduce((s, c) => s + c.completionPercent, 0) / cohorts.length) : 0,
      averageQuizScore: scoredCohorts.length ? Math.round(scoredCohorts.reduce((s, c) => s + c.averageQuizScore, 0) / scoredCohorts.length) : null,
      totalStudyMinutes: cohorts.reduce((s, c) => s + c.studyMinutes, 0),
    },
  })
})

export default router
