import mongoose from 'mongoose'

const studySessionSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  syllabus: { type: mongoose.Schema.Types.ObjectId, ref: 'Syllabus', required: true },
  plan: { type: mongoose.Schema.Types.ObjectId, ref: 'StudyPlan', required: true },
  task: { type: mongoose.Schema.Types.ObjectId, required: true },
  topic: { type: mongoose.Schema.Types.ObjectId, ref: 'Topic' },
  completedAt: { type: Date, required: true },
  durationMinutes: { type: Number, min: 5, required: true },
}, { timestamps: true })

studySessionSchema.index({ owner: 1, syllabus: 1, completedAt: -1 })
studySessionSchema.index({ owner: 1, task: 1 }, { unique: true })
export default mongoose.model('StudySession', studySessionSchema)
