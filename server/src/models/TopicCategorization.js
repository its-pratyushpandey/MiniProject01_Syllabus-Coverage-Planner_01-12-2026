import mongoose from 'mongoose'

const topicCategorizationSchema = new mongoose.Schema({
  topic: { type: mongoose.Schema.Types.ObjectId, ref: 'Topic', required: true, index: true },
  syllabus: { type: mongoose.Schema.Types.ObjectId, ref: 'Syllabus', required: true, index: true },
  category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null },
  priority: { type: String, enum: ['high', 'important', 'medium', 'low'], required: true },
  admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  adminName: { type: String, required: true, trim: true, maxlength: 80 },
  notes: { type: String, trim: true, maxlength: 400, default: '' },
}, { timestamps: true })

topicCategorizationSchema.index({ topic: 1, createdAt: -1 })
export default mongoose.model('TopicCategorization', topicCategorizationSchema)
