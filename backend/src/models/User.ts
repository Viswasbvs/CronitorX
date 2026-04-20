import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  name: String,
  email: { type: String, unique: true },
  passwordHash: String,
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization' },
  roleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Role' },
  createdAt: Date,
  lastLoginAt: Date
});

export default mongoose.model('User', userSchema, 'User');
