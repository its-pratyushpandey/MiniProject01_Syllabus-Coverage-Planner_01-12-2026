import mongoose from 'mongoose'

const questionSchema = new mongoose.Schema({
  number: { type: String, default: '' },
  text: { type: String, required: true },
  marks: { type: Number, min: 0, default: 0 },
  type: { type: String, default: 'descriptive' },
  topicIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Topic' }],
  suggestedTopic: { type: mongoose.Schema.Types.ObjectId, ref: 'Topic' },
  mappingConfidence: { type: Number, min: 0, max: 100 },
}, { _id: true })

const pastPaperSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  syllabus: { type: mongoose.Schema.Types.ObjectId, ref: 'Syllabus', required: true },
  title: { type: String, trim: true, maxlength: 140, default: '' },
  subject: { type: String, required: true, trim: true, maxlength: 120 },
  year: { type: Number, min: 1900, max: 2200 },
  originalName: { type: String, required: true },
  storedName: { type: String, required: true },
  extractedText: { type: String, default: '' },
  extractionStatus: { type: String, enum: ['complete', 'needs-review'], default: 'needs-review' },
  questions: [questionSchema],
}, { timestamps: true })

pastPaperSchema.index({ syllabus:  1, subject: 1, createdAt: -1 })
pastPaperSchema.index({ 'questions.topicIds': 1 })
export default mongoose.model('PastPaper', pastPaperSchema)
