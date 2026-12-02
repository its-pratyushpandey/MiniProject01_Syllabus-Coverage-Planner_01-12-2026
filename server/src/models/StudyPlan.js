import mongoose from 'mongoose'

const taskSchema = new mongoose.Schema({
  topic: { type: mongoose.Schema.Types.ObjectId, ref: 'Topic' },
  title: { type: String, required: true },
  date: { type: Date, required: true },
  durationMinutes: { type: Number, min: 5, required: true },
  kind: { type: String, enum: ['study', 'revision', 'practice', 'break'], default: 'study' },
  completed: { type: Boolean, default: false },
}, { timestamps: true })

const studyPlanSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  syllabus: { type: mongoose.Schema.Types.ObjectId, ref: 'Syllabus', required: true },
  title: { type: String, default: 'Adaptive study plan' },
  tasks: [taskSchema],
}, { timestamps: true })

studyPlanSchema.index({ owner: 1, syllabus: 1, updatedAt: -1 })
export default mongoose.model('StudyPlan', studyPlanSchema)
