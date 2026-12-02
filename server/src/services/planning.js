const priorityOrder = { high: 0, important: 1, medium: 2, low: 3 }
const difficultyWeight = { hard: 2, medium: 1, easy: 0 }

export function collectTopicEvidence(papers) {
  const evidence = new Map()
  for (const paper of papers) {
    for (const question of paper.questions || []) {
      const topicIds = new Set((question.topicIds || []).map((id) => id.toString()))
      for (const topicId of topicIds) {
        const row = evidence.get(topicId) || { frequency: 0, marks: 0 }
        row.frequency += 1
        row.marks += Number(question.marks) || 0
        evidence.set(topicId, row)
      }
    }
  }
  return evidence
}

export function completionPercent(topics) {
  if (!topics.length) return 0
  return Math.round(topics.reduce((total, topic) => total + (Number(topic.completion) || 0), 0) / topics.length)
}

export function rankRemainingTopics(topics, evidence = new Map(), quizResults = new Map()) {
  return topics
    .filter((topic) => topic.status !== 'completed' && (Number(topic.completion) || 0) < 100)
    .map((topic) => {
      const id = topic._id.toString()
      const history = evidence.get(id) || { frequency: 0, marks: 0 }
      const quiz = quizResults.get(id)
      const quizAccuracy = quiz?.possible ? Math.round(quiz.earned / quiz.possible * 100) : null
      const remainingMinutes = Math.max(0, Math.ceil((Number(topic.estimatedMinutes) || 60) * (1 - (Number(topic.completion) || 0) / 100)))
      return { topic, id, history, quizAccuracy, remainingMinutes }
    })
    .sort((a, b) =>
      (priorityOrder[a.topic.priority] ?? priorityOrder.medium) - (priorityOrder[b.topic.priority] ?? priorityOrder.medium)
      || b.history.frequency - a.history.frequency
      || (a.quizAccuracy ?? 101) - (b.quizAccuracy ?? 101)
      || (Number(a.topic.completion) || 0) - (Number(b.topic.completion) || 0)
      || (Number(b.topic.marks) || 0) - (Number(a.topic.marks) || 0)
      || (Number(a.topic.estimatedMinutes) || 60) - (Number(b.topic.estimatedMinutes) || 60),
    )
}

export function recommendNextTopic(topics, evidence, quizResults = new Map()) {
  const selected = rankRemainingTopics(topics, evidence, quizResults)[0]
  if (!selected) return null

  const { topic, id, history, quizAccuracy, remainingMinutes } = selected
  const reasons = []
  if (topic.priority === 'high') reasons.push('high-priority')
  else if (topic.priority === 'important') reasons.push('scoring / weightage')
  if (history.frequency) reasons.push(`mapped to ${history.frequency} past-paper question${history.frequency === 1 ? '' : 's'}`)
  if (quizAccuracy !== null && quizAccuracy < 65) reasons.push(`recent quiz accuracy is ${quizAccuracy}%`)
  if (!reasons.length) reasons.push('least-complete remaining topic')

  return {
    id,
    name: topic.name,
    subject: topic.subject,
    priority: topic.priority,
    completion: Number(topic.completion) || 0,
    remainingMinutes,
    historicalFrequency: history.frequency,
    historicalMarks: history.marks,
    quizAccuracy,
    reason: `Suggested because it is ${reasons.join(' and ')}.`,
  }
}

export function categorizeTopicsByEvidence(topics, evidence = new Map()) {
  if (!topics.length) return []
  const maxFrequency = Math.max(0, ...topics.map((topic) => evidence.get(topic._id.toString())?.frequency || 0))
  const maxMarks = Math.max(0, ...topics.map((topic) => {
    const histMarks = evidence.get(topic._id.toString())?.marks || 0
    return Math.max(histMarks, Number(topic.marks) || 0)
  }))

  return topics.map((topic) => {
    const id = topic._id.toString()
    const history = evidence.get(id) || { frequency: 0, marks: 0 }
    const effectiveMarks = Math.max(history.marks, Number(topic.marks) || 0)
    const diffScore = difficultyWeight[topic.difficulty] ?? 1

    let priority = 'medium'
    let reason = 'Moderate conceptual weight and balanced exam presence.'

    if (maxFrequency > 0) {
      if (history.frequency >= Math.max(2, Math.ceil(maxFrequency * 0.6)) || (history.frequency >= 1 && effectiveMarks >= 10 && diffScore >= 1)) {
        priority = 'high'
        reason = `Appeared in ${history.frequency} mapped past-paper question${history.frequency === 1 ? '' : 's'} (${effectiveMarks} marks).`
      } else if (history.frequency >= 1 || effectiveMarks >= Math.max(6, Math.ceil(maxMarks * 0.45))) {
        priority = 'important'
        reason = history.frequency
          ? `Scoring weightage topic (${history.frequency} past question${history.frequency === 1 ? '' : 's'}, ${effectiveMarks} marks).`
          : `Carries ${effectiveMarks} expected marks.`
      } else if (effectiveMarks <= 2 && diffScore === 0) {
        priority = 'low'
        reason = 'No mapped past-paper frequency and low weightage.'
      } else if (diffScore <= 1 && effectiveMarks === 0) {
        priority = 'low'
        reason = 'Not observed in mapped past papers yet.'
      }
    } else if (effectiveMarks > 0) {
      if (effectiveMarks >= Math.max(8, Math.ceil(maxMarks * 0.7)) || (effectiveMarks >= 5 && diffScore === 2)) {
        priority = 'high'
        reason = `High weightage (${effectiveMarks} marks) and ${topic.difficulty} difficulty.`
      } else if (effectiveMarks >= Math.max(4, Math.ceil(maxMarks * 0.4))) {
        priority = 'important'
        reason = `Strong scoring potential (${effectiveMarks} expected marks).`
      } else if (effectiveMarks <= 2 && diffScore === 0) {
        priority = 'low'
        reason = `Lower expected marks (${effectiveMarks}).`
      }
    } else {
      if (topic.difficulty === 'hard') {
        priority = 'high'
        reason = 'Marked hard difficulty; prioritize early study.'
      } else if (topic.difficulty === 'easy') {
        priority = 'low'
        reason = 'Marked easy difficulty with no paper weightage yet.'
      }
    }

    return { topicId: id, priority, reason, historicalFrequency: history.frequency, effectiveMarks }
  })
}

export function estimateStudySummary(topics, dailyStudyHours = 3, examDate = null, evidence = new Map(), quizResults = new Map()) {
  const totalEstimatedMinutes = topics.reduce((sum, topic) => sum + (Number(topic.estimatedMinutes) || 60), 0)
  const ranked = rankRemainingTopics(topics, evidence, quizResults)
  const remainingMinutes = ranked.reduce((sum, item) => sum + item.remainingMinutes, 0)
  const completedMinutes = Math.max(0, totalEstimatedMinutes - remainingMinutes)
  const dailyMinutesBudget = Math.max(30, Math.round((Number(dailyStudyHours) || 3) * 60))
  const estimatedDaysNeeded = remainingMinutes ? Math.ceil(remainingMinutes / dailyMinutesBudget) : 0

  let daysUntilExam = null
  if (examDate) {
    const diffMs = new Date(examDate).getTime() - Date.now()
    daysUntilExam = Math.max(0, Math.ceil(diffMs / 86400000))
  }

  return {
    totalEstimatedMinutes,
    completedMinutes,
    remainingMinutes,
    dailyMinutesBudget,
    estimatedDaysNeeded,
    daysUntilExam,
    feasibleBeforeExam: daysUntilExam === null ? null : estimatedDaysNeeded <= Math.max(1, daysUntilExam),
    recommendedQueue: ranked.map(({ topic, id, history, quizAccuracy, remainingMinutes: rem }) => ({
      id,
      name: topic.name,
      subject: topic.subject,
      unit: topic.unit || '',
      priority: topic.priority,
      difficulty: topic.difficulty,
      completion: Number(topic.completion) || 0,
      remainingMinutes: rem,
      marks: Number(topic.marks) || 0,
      historicalFrequency: history.frequency,
      quizAccuracy,
    })),
  }
}

export function buildDeterministicStudyTasks(topics, { dailyHours = 3, startDate = new Date(), endDate, evidence = new Map(), quizResults = new Map() }) {
  const ranked = rankRemainingTopics(topics, evidence, quizResults)
  if (!ranked.length) return { tasks: [], unscheduledCount: 0 }

  const dailyCapacity = Math.max(30, Math.round(dailyHours * 60))
  const start = new Date(startDate)
  start.setUTCHours(12, 0, 0, 0)
  const end = endDate ? new Date(endDate) : new Date(start.getTime() + 13 * 86400000)
  end.setUTCHours(23, 59, 59, 999)

  const totalDays = Math.max(1, Math.min(120, Math.floor((end.getTime() - start.getTime()) / 86400000) + 1))
  const dayBuckets = Array.from({ length: totalDays }, (_, index) => ({
    date: new Date(start.getTime() + index * 86400000),
    usedMinutes: 0,
  }))

  const blocks = []
  for (const item of ranked) {
    let remaining = Math.max(15, item.remainingMinutes)
    let sessionNumber = 1
    while (remaining > 0) {
      const duration = remaining > 75 ? 60 : Math.max(15, Math.min(60, remaining))
      blocks.push({
        topic: item.id,
        title: sessionNumber === 1 ? `Study ${item.topic.name}` : `Continue ${item.topic.name} (Part ${sessionNumber})`,
        durationMinutes: duration,
        kind: item.topic.completion > 0 || (item.quizAccuracy !== null && item.quizAccuracy < 65) ? 'revision' : 'study',
      })
      remaining -= duration
      sessionNumber += 1
    }
    if (item.topic.priority === 'high' || item.topic.priority === 'important' || item.history.frequency > 0) {
      blocks.push({
        topic: item.id,
        title: `Practice past questions: ${item.topic.name}`,
        durationMinutes: 30,
        kind: 'practice',
      })
    }
  }

  const tasks = []
  let unscheduledCount = 0
  let dayIndex = 0
  for (const block of blocks) {
    while (dayIndex < dayBuckets.length && dayBuckets[dayIndex].usedMinutes + block.durationMinutes > dailyCapacity) {
      dayIndex += 1
    }
    if (dayIndex >= dayBuckets.length) {
      unscheduledCount += 1
      continue
    }
    dayBuckets[dayIndex].usedMinutes += block.durationMinutes
    tasks.push({
      topic: block.topic,
      title: block.title,
      date: dayBuckets[dayIndex].date,
      durationMinutes: block.durationMinutes,
      kind: block.kind,
      completed: false,
    })
  }

  return { tasks, unscheduledCount }
}
