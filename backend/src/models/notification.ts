import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema({
  jobId: { type: String, ref: 'Monitor' },
  status: String, // fail, complete
  emailsSentTo: [String],
  sentAt: Date,
  alertType: String, // email, sms
  orgId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization' }
});

export default mongoose.model('Notification', notificationSchema, 'Notification');
