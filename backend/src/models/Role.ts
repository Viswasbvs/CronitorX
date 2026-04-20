import mongoose from "mongoose";

const roleSchema = new mongoose.Schema({
  name: { type: String, required: true },
  orgType: { type: String, enum: ['internal', 'client'], required: true },
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization' },
  createdAt: { type: Date, default: Date.now }
});

export default mongoose.model('Role', roleSchema, 'Role');
