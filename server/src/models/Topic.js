import mongoose from 'mongoose'

const topicSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  syllabus: { type: mongoose.Schema.Types.ObjectId, ref: 'Syllabus', required: true },
  subject: { type: String, required: true, trim: true, maxlength: 120 },
  unit: { type: String, trim: true, maxlength: 120, default: '' },
  name: { type: String, required: true, trim: true, maxlength: 180 },
  difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium' },
  priority: { type: String, enum: ['high', 'important', 'medium', 'low'], default: 'medium' },
  categorizedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  status: { type: String, enum: ['pending', 'in-progress', 'completed'], default: 'pending' },
  completion: { type: Number, min: 0, max: 100, default: 0 },
  estimatedMinutes: { type: Number, min: 5, max: 10000, default: 60 },
  marks: { type: Number, min: 0, default: 0 },
  source: { type: String, default: 'manual' },
}, { timestamps: true })

topicSchema.index({ syllabus: 1, subject: 1, unit: 1, name: 1 }, { unique: true })
topicSchema.index({ owner: 1, syllabus: 1 })
export default mongoose.model('Topic', topicSchema)
