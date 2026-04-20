// models/RerunQueue.js
import mongoose from "mongoose";

const RerunQueueSchema = new mongoose.Schema({
  jobId: { type: String, required: true },
  command: { type: String, required: true },
  apiKey: { type: String, required: true },
  triggeredBy: { type: String, default: "manual" },
  status: { type: String, default: "queued" }, // "queued", "processing", "done"
  createdAt: { type: Date, default: Date.now }
});

export default mongoose.model("RerunQueue", RerunQueueSchema, 'RerunQueue');
