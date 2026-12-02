import mongoose from 'mongoose'

const vivaQuestionSchema = new mongoose.Schema({
  topic: { type: mongoose.Schema.Types.ObjectId, ref: 'Topic', required: true },
  prompt: { type: String, required: true, maxlength: 2000 },
  answerKey: { type: String, required: true, maxlength: 4000 },
  marks: { type: Number, min: 1, max: 10, required: true },
  response: { type: String, maxlength: 4000, default: '' },
  awardedMarks: { type: Number, min: 0, default: 0 },
  feedback: { type: String, maxlength: 2000, default: '' },
  answeredAt: { type: Date },
})

const vivaAttemptSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  syllabus: { type: mongoose.Schema.Types.ObjectId, ref: 'Syllabus', required: true },
  questions: { type: [vivaQuestionSchema], required: true },
  score: { type: Number, min: 0, default: 0 },
  maxScore: { type: Number, min: 0, required: true },
  completedAt: { type: Date },
}, { timestamps: true })

vivaAttemptSchema.index({ owner: 1, syllabus: 1, createdAt: -1 })
export default mongoose.model('VivaAttempt', vivaAttemptSchema)
