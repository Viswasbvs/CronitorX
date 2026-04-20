import mongoose from "mongoose";

const logSchema = new mongoose.Schema({
  jobId: { type: String, ref: 'Monitor' },
  apiKey: { type: String, ref: 'ApiKey' },
  status: String, // start, complete, fail
  shortMessage: String,
  fullLog: String,
  timestamp: Date,
  createdAt: Date
});

export default mongoose.model('Log', logSchema, 'Log');
