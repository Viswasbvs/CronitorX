import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import axios from 'axios';
import Layout from '../components/Layout';
import moment from 'moment';

const AI_URL = 'http://localhost:8000';

interface Anomaly {
  type: string;
  severity: string;
  description: string;
  z_score?: number;
  consecutive_count?: number;
  expected_at?: string;
  deviations?: Record<string, number>;
}

interface AnomalyRun {
  timestamp: string;
  status: string;
  execution_time: number;
  memory_usage: number;
  anomaly_count: number;
  highest_severity: string;
  anomalies: Anomaly[];
}

interface Report {
  job_name: string;
  window_hours: number;
  runs_scanned: number;
  anomalous_runs: number;
  anomaly_rate: number;
  report: AnomalyRun[];
}

const SEV_STYLE: Record<string, string> = {
  CRITICAL: 'bg-red-600 text-white',
  HIGH:     'bg-orange-500 text-white',
  MEDIUM:   'bg-yellow-400 text-gray-900',
  LOW:      'bg-blue-400 text-white',
  NONE:     'bg-gray-200 text-gray-600',
};

const TYPE_ICON: Record<string, string> = {
  MULTIVARIATE_ANOMALY: '🤖',
  ZSCORE_OUTLIER:       '📊',
  MISSING_RUN:          '⏰',
  REPEATED_FAILURE:     '🔁',
  BURST_FAILURE:        '💥',
};

export default function AnomalyDashboard() {
  const [jobName, setJobName]     = useState('');
  const [orgId, setOrgId]         = useState('');
  const [hours, setHours]         = useState(24);
  const [report, setReport]       = useState<Report | null>(null);
  const [loading, setLoading]     = useState(false);
  const [expanded, setExpanded]   = useState<number | null>(null);
  const [trainLoading, setTrainLoading] = useState(false);

  const fetchReport = async () => {
    if (!jobName.trim()) { toast.error('Enter a job name'); return; }
    setLoading(true);
    setReport(null);
    try {
      const params = new URLSearchParams({ hours: String(hours) });
      if (orgId) params.set('org_id', orgId);
      const res = await axios.get(`${AI_URL}/anomaly/report/${encodeURIComponent(jobName)}?${params}`);
      setReport(res.data);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to fetch anomaly report');
    } finally {
      setLoading(false);
    }
  };

  const trainModel = async () => {
    setTrainLoading(true);
    try {
      const res = await axios.post(`${AI_URL}/anomaly/train`);
      toast.success(`Model trained on ${res.data.samples_trained} samples`);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Training failed');
    } finally {
      setTrainLoading(false);
    }
  };

  const severityCount = (sev: string) =>
    report?.report.filter(r => r.highest_severity === sev).length ?? 0;

  return (
    <Layout>
      <div className="p-6 bg-slate-100 min-h-screen">

        {/* Header */}
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Anomaly Detection</h1>
            <p className="text-gray-500 text-sm mt-1">
              IsolationForest · Z-score · Missing Runs · Repeated Failures
            </p>
          </div>
          <button
            onClick={trainModel}
            disabled={trainLoading}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg disabled:opacity-50 transition"
          >
            {trainLoading ? 'Training…' : '🧠 Train Model'}
          </button>
        </div>

        {/* Query bar */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 mb-6">
          <div className="flex flex-wrap gap-3 items-end">
            <div className="flex-1 min-w-[180px]">
              <label className="text-xs font-semibold text-gray-500 mb-1 block">Job Name</label>
              <input
                value={jobName}
                onChange={e => setJobName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && fetchReport()}
                placeholder="e.g. etl_orders"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
            </div>
            <div className="w-48">
              <label className="text-xs font-semibold text-gray-500 mb-1 block">Org ID (optional)</label>
              <input
                value={orgId}
                onChange={e => setOrgId(e.target.value)}
                placeholder="org_abc123"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
            </div>
            <div className="w-36">
              <label className="text-xs font-semibold text-gray-500 mb-1 block">Window (hours)</label>
              <select
                value={hours}
                onChange={e => setHours(Number(e.target.value))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
              >
                {[6, 12, 24, 48, 72, 168].map(h => (
                  <option key={h} value={h}>{h}h</option>
                ))}
              </select>
            </div>
            <button
              onClick={fetchReport}
              disabled={loading}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg disabled:opacity-50 transition"
            >
              {loading ? 'Scanning…' : '🔍 Scan'}
            </button>
          </div>
        </div>

        {/* Summary cards */}
        {report && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
              {[
                { label: 'Runs Scanned',    value: report.runs_scanned,                       cls: 'bg-white' },
                { label: 'Anomalous Runs',  value: report.anomalous_runs,                     cls: 'bg-white' },
                { label: 'Anomaly Rate',    value: `${(report.anomaly_rate * 100).toFixed(1)}%`, cls: 'bg-white' },
                { label: 'Critical / High', value: `${severityCount('CRITICAL')} / ${severityCount('HIGH')}`, cls: 'bg-red-50' },
                { label: 'Medium / Low',    value: `${severityCount('MEDIUM')} / ${severityCount('LOW')}`,    cls: 'bg-yellow-50' },
              ].map(card => (
                <div key={card.label} className={`${card.cls} rounded-xl border border-gray-200 shadow-sm p-4`}>
                  <p className="text-xs text-gray-500 font-medium">{card.label}</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">{card.value}</p>
                </div>
              ))}
            </div>

            {/* Anomaly list */}
            {report.report.length === 0 ? (
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-12 text-center">
                <p className="text-4xl mb-3">✅</p>
                <p className="text-gray-600 font-semibold">No anomalies detected in the last {hours}h</p>
              </div>
            ) : (
              <div className="space-y-3">
                {report.report.map((run, i) => (
                  <div
                    key={i}
                    className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden"
                  >
                    {/* Row header */}
                    <div
                      className="flex items-center justify-between px-5 py-4 cursor-pointer hover:bg-gray-50 transition"
                      onClick={() => setExpanded(expanded === i ? null : i)}
                    >
                      <div className="flex items-center gap-3">
                        <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${SEV_STYLE[run.highest_severity]}`}>
                          {run.highest_severity}
                        </span>
                        <span className="text-sm font-semibold text-gray-800">
                          {run.anomaly_count} anomal{run.anomaly_count === 1 ? 'y' : 'ies'}
                        </span>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                          run.status === 'failure' ? 'bg-red-100 text-red-700' :
                          run.status === 'success' ? 'bg-green-100 text-green-700' :
                          'bg-gray-100 text-gray-600'
                        }`}>
                          {run.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 text-xs text-gray-500">
                        <span>⏱ {run.execution_time?.toFixed(1)}s</span>
                        <span>🧠 {run.memory_usage?.toFixed(1)}%</span>
                        <span>{moment(run.timestamp).format('MMM DD, HH:mm')}</span>
                        <span className="text-gray-400">{expanded === i ? '▲' : '▼'}</span>
                      </div>
                    </div>

                    {/* Expanded anomaly details */}
                    {expanded === i && (
                      <div className="border-t border-gray-100 px-5 py-4 space-y-3 bg-gray-50">
                        {run.anomalies.map((a, j) => (
                          <div key={j} className="bg-white rounded-lg border border-gray-200 p-4">
                            <div className="flex items-center gap-2 mb-2">
                              <span className="text-lg">{TYPE_ICON[a.type] ?? '⚠️'}</span>
                              <span className="text-xs font-bold text-gray-500 uppercase tracking-wide">{a.type.replace(/_/g, ' ')}</span>
                              <span className={`text-xs font-bold px-2 py-0.5 rounded-full ml-auto ${SEV_STYLE[a.severity]}`}>
                                {a.severity}
                              </span>
                            </div>
                            <p className="text-sm text-gray-700">{a.description}</p>

                            {/* Z-score deviations */}
                            {a.deviations && (
                              <div className="mt-3 flex flex-wrap gap-2">
                                {Object.entries(a.deviations).map(([k, v]) => (
                                  <span key={k} className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded-full">
                                    {k}: {v}σ
                                  </span>
                                ))}
                              </div>
                            )}

                            {/* Consecutive count */}
                            {a.consecutive_count !== undefined && (
                              <p className="text-xs text-gray-500 mt-2">
                                Consecutive failures: <strong>{a.consecutive_count}</strong>
                              </p>
                            )}

                            {/* Expected at */}
                            {a.expected_at && (
                              <p className="text-xs text-gray-500 mt-2">
                                Expected at: <strong>{moment(a.expected_at).format('MMM DD, HH:mm UTC')}</strong>
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* Empty state */}
        {!report && !loading && (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-16 text-center">
            <p className="text-5xl mb-4">🔬</p>
            <p className="text-gray-600 font-semibold text-lg">Enter a job name and click Scan</p>
            <p className="text-gray-400 text-sm mt-2">
              Runs IsolationForest · Z-score · Missing Run · Repeated Failure detectors
            </p>
          </div>
        )}
      </div>
    </Layout>
  );
}
