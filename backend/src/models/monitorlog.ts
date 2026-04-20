import mongoose from 'mongoose';

const monitorLogSchema = new mongoose.Schema({
  runId: {
    type: String,
    required: true,
    unique: true // this is now the unique identifier
  },
  jobId: String,
  apiKey: String,
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization' },
  status: String,
  shortMessage: String,
  fullLog: String,
  startedAt: Date,
  completedAt: Date,
  triggeredBy: String,
  createdAt: {
    type: Date,
    default: Date.now
  }
});

export default mongoose.model('MonitorLog', monitorLogSchema, 'MonitorLog');
