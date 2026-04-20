import { useEffect, useState } from 'react';
import InternalLayout from '../components/InternalLayout';
import { useInternalGuard } from '../useInternalGuard';
import API from '../../api/axios';

export default function AuditLogs() {
  useInternalGuard();

  const [logs, setLogs]       = useState<any[]>([]);
  const [total, setTotal]     = useState(0);
  const [page, setPage]       = useState(1);
  const [loading, setLoading] = useState(true);
  const limit = 50;

  useEffect(() => {
    setLoading(true);
    API.get(`/internal/audit-logs?page=${page}&limit=${limit}`)
      .then(r => { setLogs(r.data.data?.logs || []); setTotal(r.data.data?.total || 0); })
      .finally(() => setLoading(false));
  }, [page]);

  const statusColor = (s: string) =>
    s === 'success' || s === 'complete' ? 'text-green-400'
    : s === 'failed' ? 'text-red-400'
    : 'text-yellow-400';

  return (
    <InternalLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Audit Logs</h1>
        <p className="text-gray-400 text-sm mt-1">All monitor run logs across every organisation — {total} total</p>
      </div>

      {loading ? (
        <div className="text-gray-400">Loading...</div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-gray-700">
            <table className="w-full text-sm">
              <thead className="bg-gray-800 text-gray-400 uppercase text-xs">
                <tr>
                  {['Run ID', 'Job ID', 'Status', 'Triggered By', 'Started At', 'Completed At', 'Message'].map(h => (
                    <th key={h} className="px-4 py-3 text-left">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {logs.map((log) => (
                  <tr key={log._id} className="hover:bg-gray-800 transition">
                    <td className="px-4 py-3 font-mono text-xs text-gray-300">{log.runId}</td>
                    <td className="px-4 py-3 text-gray-300">{log.jobId}</td>
                    <td className={`px-4 py-3 font-semibold ${statusColor(log.status)}`}>{log.status}</td>
                    <td className="px-4 py-3 text-gray-400">{log.triggeredBy || '—'}</td>
                    <td className="px-4 py-3 text-gray-400 text-xs">{log.startedAt ? new Date(log.startedAt).toLocaleString() : '—'}</td>
                    <td className="px-4 py-3 text-gray-400 text-xs">{log.completedAt ? new Date(log.completedAt).toLocaleString() : '—'}</td>
                    <td className="px-4 py-3 text-gray-500 text-xs truncate max-w-xs">{log.shortMessage || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between mt-4 text-sm text-gray-400">
            <span>Page {page} of {Math.ceil(total / limit)}</span>
            <div className="flex gap-2">
              <button disabled={page === 1} onClick={() => setPage(p => p - 1)}
                className="px-3 py-1 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-40">← Prev</button>
              <button disabled={page >= Math.ceil(total / limit)} onClick={() => setPage(p => p + 1)}
                className="px-3 py-1 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-40">Next →</button>
            </div>
          </div>
        </>
      )}
    </InternalLayout>
  );
}
