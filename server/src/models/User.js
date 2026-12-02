import mongoose from 'mongoose'

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['student', 'admin'], default: 'student' },
  course: { type: String, trim: true, maxlength: 120, default: '' },
  institutionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Institution', default: null },
  plan: { type: String, enum: ['free', 'pro'], default: 'free' },
  dailyStudyHours: { type: Number, min: 0.5, max: 16, default: 3 },
}, { timestamps: true })

export default mongoose.model('User', userSchema)
