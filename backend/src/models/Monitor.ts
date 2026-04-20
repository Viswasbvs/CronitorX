import mongoose from "mongoose";

const monitorSchema = new mongoose.Schema({
  name: { type: String, required: true },
  jobId: { type: String, unique: true, required: true }, // short ID
  command: { type: String, required: true },
  schedule: { type: String, required: true }, // crontab format

  apiKey: { type: String, required: true, ref: 'ApiKey' },
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },

  lastPingStatus: { type: String, enum: ['start', 'complete', 'failed'], default: null },
  lastPingTime: { type: Date },
  lastPingMessage: { type: String },

  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

export default mongoose.model("Monitor", monitorSchema, 'Monitor');
