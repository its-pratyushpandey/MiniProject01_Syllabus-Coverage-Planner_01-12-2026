import mongoose from 'mongoose'

const syllabusSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  institution: { type: String, trim: true, maxlength: 120, default: '' },
  institutionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Institution', default: null, index: true },
  examDate: { type: Date },
  description: { type: String, trim: true, maxlength: 1000, default: '' },
}, { timestamps: true })

syllabusSchema.index({ owner: 1, title: 1 }, { unique: true })
export default mongoose.model('Syllabus', syllabusSchema)
