import mongoose from 'mongoose'

const progressLogSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  syllabus: { type: mongoose.Schema.Types.ObjectId, ref: 'Syllabus', required: true },
  topic: { type: mongoose.Schema.Types.ObjectId, ref: 'Topic', required: true },
  completionPercent: { type: Number, min: 0, max: 100, required: true },
  status: { type: String, enum: ['pending', 'in-progress', 'completed'], required: true },
  note: { type: String, trim: true, maxlength: 200, default: '' },
}, { timestamps: true })

progressLogSchema.index({ owner: 1, syllabus: 1, createdAt: -1 })
progressLogSchema.index({ topic: 1, createdAt: -1 })
export default mongoose.model('ProgressLog', progressLogSchema)
