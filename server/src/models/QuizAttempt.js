import mongoose from 'mongoose'

const quizAttemptSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  syllabus: { type: mongoose.Schema.Types.ObjectId, ref: 'Syllabus', required: true },
  questions: { type: [mongoose.Schema.Types.Mixed], required: true },
  answers: { type: [String], default: [] },
  score: { type: Number, min: 0, default: 0 },
  maxScore: { type: Number, min: 0, default: 0 },
  feedback: { type: mongoose.Schema.Types.Mixed },
  submittedAt: { type: Date },
}, { timestamps: true })

export default mongoose.model('QuizAttempt', quizAttemptSchema)
