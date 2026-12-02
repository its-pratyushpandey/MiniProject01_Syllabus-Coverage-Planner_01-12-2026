import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildDeterministicStudyTasks,
  categorizeTopicsByEvidence,
  collectTopicEvidence,
  completionPercent,
  estimateStudySummary,
  recommendNextTopic,
} from '../src/services/planning.js'

test('historical evidence counts each mapped question once per topic', () => {
  const evidence = collectTopicEvidence([{
    questions: [
      { topicIds: ['topic-a', 'topic-a'], marks: 4 },
      { topicIds: ['topic-a', 'topic-b'], marks: 6 },
    ],
  }])

  assert.deepEqual(evidence.get('topic-a'), { frequency: 2, marks: 10 })
  assert.deepEqual(evidence.get('topic-b'), { frequency: 1, marks: 6 })
})

test('completion percentage includes partial progress', () => {
  assert.equal(completionPercent([{ completion: 50 }, { completion: 100 }, { completion: 0 }]), 50)
  assert.equal(completionPercent([]), 0)
})

test('next-topic recommendation prioritizes unfinished high-priority topics using evidence', () => {
  const topics = [
    { _id: 'complete', name: 'Done', status: 'completed', completion: 100, priority: 'high' },
    { _id: 'scoring', name: 'Scoring topic', subject: 'Maths', status: 'pending', completion: 0, priority: 'important', estimatedMinutes: 45 },
    { _id: 'high', name: 'High priority topic', subject: 'Maths', status: 'in-progress', completion: 25, priority: 'high', estimatedMinutes: 60 },
  ]
  const evidence = new Map([['scoring', { frequency: 3, marks: 12 }], ['high', { frequency: 1, marks: 2 }]])
  const recommendation = recommendNextTopic(topics, evidence)

  assert.equal(recommendation.id, 'high')
  assert.equal(recommendation.remainingMinutes, 45)
  assert.match(recommendation.reason, /high-priority/)
})

test('deterministic topic categorization classifies high, important, and low topics from past paper evidence', () => {
  const topics = [
    { _id: 't1', name: 'Normalization', difficulty: 'hard', marks: 10 },
    { _id: 't2', name: 'Indexing', difficulty: 'medium', marks: 6 },
    { _id: 't3', name: 'Legacy Tape Storage', difficulty: 'easy', marks: 2 },
  ]
  const evidence = new Map([
    ['t1', { frequency: 3, marks: 24 }],
    ['t2', { frequency: 1, marks: 8 }],
  ])
  const result = categorizeTopicsByEvidence(topics, evidence)
  assert.equal(result.find((r) => r.topicId === 't1').priority, 'high')
  assert.equal(result.find((r) => r.topicId === 't2').priority, 'important')
  assert.equal(result.find((r) => r.topicId === 't3').priority, 'low')
})

test('study time estimation and deterministic schedule respect daily study capacity and deadline', () => {
  const topics = [
    { _id: 't1', name: 'Transactions', subject: 'DBMS', priority: 'high', difficulty: 'hard', completion: 0, estimatedMinutes: 120, marks: 12 },
    { _id: 't2', name: 'ER Model', subject: 'DBMS', priority: 'low', difficulty: 'easy', completion: 50, estimatedMinutes: 60, marks: 4 },
  ]
  const summary = estimateStudySummary(topics, 2, new Date(Date.now() + 5 * 86400000))
  assert.equal(summary.remainingMinutes, 150)
  assert.equal(summary.estimatedDaysNeeded, 2)
  assert.equal(summary.feasibleBeforeExam, true)
  assert.equal(summary.recommendedQueue[0].id, 't1')

  const startDate = new Date('2026-12-02T00:00:00.000Z')
  const endDate = new Date('2026-12-05T00:00:00.000Z')
  const { tasks, unscheduledCount } = buildDeterministicStudyTasks(topics, { dailyHours: 2, startDate, endDate })
  assert.equal(unscheduledCount, 0)
  assert.ok(tasks.length >= 3)
  const minutesByDay = new Map()
  for (const task of tasks) {
    const day = task.date.toISOString().slice(0, 10)
    minutesByDay.set(day, (minutesByDay.get(day) || 0) + task.durationMinutes)
  }
  for (const total of minutesByDay.values()) assert.ok(total <= 120)
})
