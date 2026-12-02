import mongoose from 'mongoose'

const analysisResultSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  syllabus: { type: mongoose.Schema.Types.ObjectId, ref: 'Syllabus', required: true },
  kind: { type: String, enum: ['predictions'], required: true },
  provider: { type: String, enum: ['gemini', 'groq'], required: true },
  payload: { type: mongoose.Schema.Types.Mixed, required: true },
}, { timestamps: true })

analysisResultSchema.index({ owner: 1, syllabus: 1, kind: 1, createdAt: -1 })
export default mongoose.model('AnalysisResult', analysisResultSchema)
