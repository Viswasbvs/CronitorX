import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import axios from 'axios';
import useAxiosWithAuth from '../hooks/useAxiosWithAuth';
import Layout from '../components/Layout';
import moment from 'moment';

const AI_URL = 'http://localhost:8000';

interface StatusLog {
  status: string;
  startedAt: string;
  completedAt: string;
  createdAt: string;
}

interface Monitor {
  _id: string;
  name: string;
  jobId: string;
  command: string;
  schedule: string;
  lastPingStatus: string;
  lastPingTime: string;
  lastStatusLogs: StatusLog[];
}

interface AIPrediction {
  will_fail: boolean;
  failure_probability: number;
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH';
  risk_factors: string[];
  recommendation: string;
}

function formatDuration(logs: StatusLog[]): string {
  const completed = logs.filter(l => l.startedAt && l.completedAt);
  if (!completed.length) return '--';
  const avg = completed.reduce((sum, l) =>
    sum + moment(l.completedAt).diff(moment(l.startedAt), 'seconds'), 0) / completed.length;
  if (avg < 60) return `${Math.round(avg)}s`;
  if (avg < 3600) return `${Math.round(avg / 60)}m`;
  return `${Math.round(avg / 3600)}h`;
}

function lastIncident(logs: StatusLog[]): string {
  const failed = logs.find(l => l.status === 'failed');
  return failed ? moment(failed.createdAt).fromNow() : '--';
}

function barColor(status: string): string {
  if (status === 'complete' || status === 'success') return 'bg-green-500';
  if (status === 'failed') return 'bg-red-400';
  if (status === 'running' || status === 'start') return 'bg-blue-400';
  return 'bg-gray-200';
}

function healthLabel(status: string): { label: string; cls: string } {
  if (status === 'complete' || status === 'success') return { label: 'Healthy', cls: 'bg-green-500 text-white' };
  if (status === 'failed') return { label: 'Failed', cls: 'bg-red-500 text-white' };
  if (status === 'running' || status === 'start') return { label: 'Running', cls: 'bg-blue-500 text-white' };
  return { label: 'Unknown', cls: 'bg-gray-400 text-white' };
}

const RISK_STYLE: Record<string, string> = {
  HIGH:   'bg-red-100 text-red-700 border border-red-200',
  MEDIUM: 'bg-yellow-100 text-yellow-700 border border-yellow-200',
  LOW:    'bg-green-100 text-green-700 border border-green-200',
};

const RISK_DOT: Record<string, string> = {
  HIGH:   'bg-red-500',
  MEDIUM: 'bg-yellow-400',
  LOW:    'bg-green-500',
};

// Build a minimal prediction payload from the monitor's last status logs
function buildPredictPayload(monitor: Monitor) {
  const logs = monitor.lastStatusLogs || [];
  const failures = logs.filter(l => l.status === 'failed').length;
  const completed = logs.filter(l => l.startedAt && l.completedAt);
  const avgExec = completed.length
    ? completed.reduce((s, l) => s + moment(l.completedAt).diff(moment(l.startedAt), 'seconds'), 0) / completed.length
    : 60;
  const consecutive = (() => {
    let c = 0;
    for (const l of logs) { if (l.status === 'failed') c++; else break; }
    return c;
  })();

  return {
    job_id:               monitor.jobId,
    org_id:               'default',
    job_name:             monitor.name,
    execution_time:       Math.round(avgExec),
    cpu_usage:            40,
    memory_usage:         50,
    retry_count:          0,
    previous_failures:    failures,
    last_run_status:      monitor.lastPingStatus === 'failed' ? 1 : 0,
    consecutive_failures: consecutive,
    failure_rate_7d:      logs.length ? failures / logs.length : 0,
  };
}

export default function Dashboard() {
  const [monitors, setMonitors]       = useState<Monitor[]>([]);
  const [loading, setLoading]         = useState(true);
  const [predictions, setPredictions] = useState<Record<string, AIPrediction>>({});
  const [openPopover, setOpenPopover] = useState<string | null>(null);
  const axiosWithAuth = useAxiosWithAuth();
  const navigate = useNavigate();

  useEffect(() => { fetchMonitors(); }, []);

  const fetchMonitors = async () => {
    try {
      const res = await axiosWithAuth.get('/monitors');
      const data: Monitor[] = res.data.data || [];
      setMonitors(data);
      // Fire predictions for all monitors in parallel (best-effort)
      fetchAllPredictions(data);
    } catch {
      toast.error('Failed to fetch monitors');
    } finally {
      setLoading(false);
    }
  };

  const fetchAllPredictions = async (data: Monitor[]) => {
    const results = await Promise.allSettled(
      data.map(m =>
        axios.post(`${AI_URL}/predict`, buildPredictPayload(m))
          .then(r => ({ jobId: m.jobId, pred: r.data as AIPrediction }))
      )
    );
    const map: Record<string, AIPrediction> = {};
    for (const r of results) {
      if (r.status === 'fulfilled') map[r.value.jobId] = r.value.pred;
    }
    setPredictions(map);
  };

  const deleteMonitor = async (e: React.MouseEvent, jobId: string) => {
    e.stopPropagation();
    if (!confirm('Delete this monitor?')) return;
    try {
      await axiosWithAuth.delete(`/monitors/${jobId}`);
      toast.success('Monitor deleted');
      fetchMonitors();
    } catch {
      toast.error('Failed to delete monitor');
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-screen">
          <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-blue-500" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="p-6 bg-slate-100 min-h-screen" onClick={() => setOpenPopover(null)}>
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Jobs</h1>
          <button className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-lg font-semibold text-sm">
            + Add Monitor
          </button>
        </div>

        {monitors.length === 0 ? (
          <div className="bg-white rounded-lg shadow p-12 text-center">
            <p className="text-gray-500 text-lg">No monitors found</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {monitors.map((monitor) => {
              const logs     = monitor.lastStatusLogs || [];
              const barSlots = Array.from({ length: 30 }, (_, i) => logs[i] ?? null);
              const health   = healthLabel(monitor.lastPingStatus);
              const pred     = predictions[monitor.jobId];

              return (
                <div
                  key={monitor._id}
                  onClick={() => navigate(`/monitor/${monitor.jobId}`)}
                  className="bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition cursor-pointer overflow-hidden relative"
                >
                  {/* Top: name + badges */}
                  <div className="flex justify-between items-start p-4 pb-3 border-b border-gray-100">
                    <h3 className="text-lg font-bold text-gray-900 leading-tight">{monitor.name}</h3>
                    <div className="flex items-center gap-1.5 ml-2 shrink-0">
                      <span className="text-xs font-medium text-gray-500 bg-gray-100 px-2 py-1 rounded">Job</span>

                      {/* AI Risk badge */}
                      {pred ? (
                        <div className="relative">
                          <button
                            onClick={e => { e.stopPropagation(); setOpenPopover(openPopover === monitor.jobId ? null : monitor.jobId); }}
                            className={`flex items-center gap-1 text-xs font-bold px-2 py-1 rounded ${RISK_STYLE[pred.risk_level]}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${RISK_DOT[pred.risk_level]}`} />
                            {pred.risk_level}
                          </button>

                          {/* Popover */}
                          {openPopover === monitor.jobId && (
                            <div
                              onClick={e => e.stopPropagation()}
                              className="absolute right-0 top-8 z-50 w-72 bg-white rounded-xl shadow-xl border border-gray-200 p-4"
                            >
                              <div className="flex items-center justify-between mb-3">
                                <p className="text-sm font-bold text-gray-800">🔮 AI Prediction</p>
                                <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${RISK_STYLE[pred.risk_level]}`}>
                                  {pred.risk_level}
                                </span>
                              </div>

                              {/* Probability bar */}
                              <div className="mb-3">
                                <div className="flex justify-between text-xs text-gray-500 mb-1">
                                  <span>Failure probability</span>
                                  <span className="font-bold">{(pred.failure_probability * 100).toFixed(1)}%</span>
                                </div>
                                <div className="w-full bg-gray-100 rounded-full h-2">
                                  <div
                                    className={`h-2 rounded-full ${pred.failure_probability >= 0.7 ? 'bg-red-500' : pred.failure_probability >= 0.4 ? 'bg-yellow-400' : 'bg-green-500'}`}
                                    style={{ width: `${pred.failure_probability * 100}%` }}
                                  />
                                </div>
                              </div>

                              {/* Top risk factors */}
                              <div className="mb-3">
                                <p className="text-xs font-semibold text-gray-500 mb-1.5">Risk Factors</p>
                                <ul className="space-y-1">
                                  {pred.risk_factors.slice(0, 3).map((f, i) => (
                                    <li key={i} className="text-xs text-gray-600 flex gap-1.5">
                                      <span className="text-orange-400 shrink-0">▸</span>{f}
                                    </li>
                                  ))}
                                </ul>
                              </div>

                              <p className="text-xs text-gray-500 italic">{pred.recommendation}</p>

                              <button
                                onClick={e => { e.stopPropagation(); navigate(`/monitor/${monitor.jobId}`); }}
                                className="mt-3 w-full text-xs text-indigo-600 hover:text-indigo-800 font-semibold text-center"
                              >
                                View full AI insights →
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-gray-300 px-2 py-1">AI…</span>
                      )}
                    </div>
                  </div>

                  {/* Stats grid */}
                  <div className="p-4 grid grid-cols-2 gap-y-3">
                    <div>
                      <p className="text-xs text-gray-400 font-medium mb-0.5">Duration</p>
                      <p className="text-base font-semibold text-gray-800">{formatDuration(logs)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 font-medium mb-0.5">Expected</p>
                      <p className="text-base font-semibold text-gray-800">--</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 font-medium mb-0.5">Last Event</p>
                      <p className="text-base font-semibold text-gray-800">
                        {monitor.lastPingTime ? moment(monitor.lastPingTime).fromNow() : '--'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 font-medium mb-0.5">Last Incident</p>
                      <p className="text-base font-semibold text-gray-800">{lastIncident(logs)}</p>
                    </div>
                  </div>

                  {/* History bar + health badge */}
                  <div className="flex items-center gap-2 px-4 pb-4">
                    <div className="flex gap-0.5 flex-1">
                      {barSlots.map((log, i) => (
                        <div
                          key={i}
                          className={`h-6 flex-1 rounded-sm ${log ? barColor(log.status) : 'bg-gray-200'}`}
                          title={log ? `${log.status} — ${moment(log.createdAt).format('MMM DD HH:mm')}` : 'No data'}
                        />
                      ))}
                    </div>
                    <span className={`text-xs font-bold px-3 py-1.5 rounded-lg shrink-0 ${health.cls}`}>
                      {health.label}
                    </span>
                  </div>

                  {/* Delete */}
                  <div className="px-4 pb-3 flex justify-end">
                    <button
                      onClick={e => deleteMonitor(e, monitor.jobId)}
                      className="text-xs text-red-400 hover:text-red-600 font-medium"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Layout>
  );
}
