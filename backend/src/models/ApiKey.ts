import mongoose from "mongoose";

const apiKeySchema = new mongoose.Schema({
  key: { type: String, unique: true },
  hashedKey: String,
  label: String,
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization' },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdAt: Date,
  lastUsedAt: Date,
  expiresAt: { type: Date, default: null },
  isActive: Boolean
});

export default mongoose.model('ApiKey', apiKeySchema, 'ApiKey');
