import mongoose from "mongoose";

const rerunSchema = new mongoose.Schema({
  jobId: { type: String, required: true },
  apiKey: { type: String, required: true },
  triggeredBy: { type: String, default: "manual" }, // string instead of ObjectId
  triggerSource: { type: String, enum: ['manual', 'system', 'sync_now'], default: 'manual' },
  status: { type: String, enum: ['pending', 'running', 'success', 'failed'], required: true },
  outputLog: { type: String },
  startedAt: { type: Date, required: true },
  completedAt: { type: Date, required: true },
  createdAt: { type: Date, default: Date.now }
});


export default mongoose.model('Rerun', rerunSchema, 'Rerun');
