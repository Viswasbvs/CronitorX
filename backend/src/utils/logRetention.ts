import MonitorLog from '../models/monitorlog';

/**
 * Keep only the most recent 100 logs per jobId.
 */
export const enforceLogLimit = async (jobId: string, maxLogs = 100) => {
  try {
    const count = await MonitorLog.countDocuments({ jobId });
    if (count > maxLogs) {
      const excess = count - maxLogs;

      const oldestLogs = await MonitorLog.find({ jobId })
        .sort({ createdAt: 1 })
        .limit(excess)
        .select('_id');

      const idsToDelete = oldestLogs.map(log => log._id);

      if (idsToDelete.length > 0) {
        await MonitorLog.deleteMany({ _id: { $in: idsToDelete } });
        console.log(`🧹 Deleted ${idsToDelete.length} old logs for jobId ${jobId}`);
      }
    }
  } catch (err: any) {
    console.error(`❌ Log retention failed for jobId ${jobId}:`, err.message);
  }
};
