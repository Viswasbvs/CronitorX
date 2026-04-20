import mongoose from "mongoose";

const organizationSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  emailDomain: { type: String, required: true, lowercase: true },
  orgType: { type: String, enum: ['internal', 'client'], default: 'client' }
}, {
  timestamps: { createdAt: true, updatedAt: false }
});

export default mongoose.model('Organization', organizationSchema, 'Organization');
