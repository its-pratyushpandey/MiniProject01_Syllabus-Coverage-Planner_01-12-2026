import mongoose from 'mongoose'

const revisionScheduleSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  syllabus: { type: mongoose.Schema.Types.ObjectId, ref: 'Syllabus', required: true },
  topic: { type: mongoose.Schema.Types.ObjectId, ref: 'Topic', required: true },
  dueAt: { type: Date, required: true, index: true },
  intervalDays: { type: Number, min: 1, max: 30, required: true },
  lastAccuracy: { type: Number, min: 0, max: 100, required: true },
  status: { type: String, enum: ['pending', 'completed'], default: 'pending' },
  completedAt: { type: Date },
}, { timestamps: true })

revisionScheduleSchema.index(
  { owner: 1, syllabus: 1, topic: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' } },
)
export default mongoose.model('RevisionSchedule', revisionScheduleSchema)
