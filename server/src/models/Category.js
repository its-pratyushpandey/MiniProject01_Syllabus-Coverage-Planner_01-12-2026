import mongoose from 'mongoose'

const categorySchema = new mongoose.Schema({
  key: { type: String, enum: ['high', 'important', 'medium', 'low'], required: true, unique: true },
  label: { type: String, required: true, trim: true, maxlength: 60 },
  description: { type: String, trim: true, maxlength: 240, default: '' },
  weight: { type: Number, min: 1, max: 10, default: 5 },
}, { timestamps: true })

const Category = mongoose.model('Category', categorySchema)

const defaults = [
  { key: 'high', label: 'High priority', description: 'Frequently tested core topics requiring earliest mastery.', weight: 10 },
  { key: 'important', label: 'Scoring / weightage', description: 'High-mark and high-scoring topics in past papers.', weight: 8 },
  { key: 'medium', label: 'Medium', description: 'Balanced conceptual topics to cover after core units.', weight: 5 },
  { key: 'low', label: 'Less important', description: 'Lower frequency and lower weightage topics.', weight: 2 },
]

export async function ensureDefaultCategories() {
  for (const item of defaults) {
    await Category.updateOne({ key: item.key }, { $setOnInsert: item }, { upsert: true })
  }
  return Category.find().sort({ weight: -1 }).lean()
}

export default Category
