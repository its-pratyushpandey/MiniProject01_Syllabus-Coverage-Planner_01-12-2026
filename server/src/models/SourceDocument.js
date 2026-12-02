import mongoose from 'mongoose'

const sourceDocumentSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  syllabus: { type: mongoose.Schema.Types.ObjectId, ref: 'Syllabus', required: true },
  originalName: { type: String, required: true },
  storedName: { type: String, required: true },
  mimeType: { type: String, required: true },
  kind: { type: String, enum: ['syllabus', 'learning-material'], default: 'syllabus' },
  extractedText: { type: String, default: '' },
}, { timestamps: true })

sourceDocumentSchema.index({ owner: 1, syllabus: 1, createdAt: -1 })
export default mongoose.model('SourceDocument', sourceDocumentSchema)
