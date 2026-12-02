import mongoose from 'mongoose'

const chatMessageSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  syllabus: { type: mongoose.Schema.Types.ObjectId, ref: 'Syllabus', required: true },
  role: { type: String, enum: ['user', 'assistant'], required: true },
  content: { type: String, required: true, maxlength: 12000 },
  sources: [{ type: String }],
}, { timestamps: true })

chatMessageSchema.index({ owner: 1, syllabus: 1, createdAt: 1 })
export default mongoose.model('ChatMessage', chatMessageSchema)
