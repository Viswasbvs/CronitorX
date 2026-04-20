import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import axios from 'axios';
import useAxiosWithAuth from '../hooks/useAxiosWithAuth';
import Layout from '../components/Layout';
import moment from 'moment';

// ── Log line classifier ────────────────────────────────────────────────────
type LineLevel = 'error' | 'warn' | 'success' | 'info' | 'normal';

function classifyLine(line: string): LineLevel {
  const l = line.toLowerCase();
  if (/error|exception|traceback|fatal|critical|failed|failure|errno/.test(l)) return 'error';
  if (/warn|warning|deprecated|caution/.test(l)) return 'warn';
  if (/success|complete|done|finished|ok|passed/.test(l)) return 'success';
  if (/info|debug|starting|running|connecting/.test(l)) return 'info';
  return 'normal';
}

const LINE_COLORS: Record<LineLevel, string> = {
  error:   'text-red-400',
  warn:    'text-yellow-400',
  success: 'text-green-400',
  info:    'text-blue-300',
  normal:  'text-gray-300',
};

const MAP_COLORS: Record<LineLevel, string> = {
  error:   '#f87171',
  warn:    '#facc15',
  success: '#4ade80',
  info:    '#93c5fd',
  normal:  'transparent',
};

// ── LogViewer component ────────────────────────────────────────────────────
function LogViewer({ content, title, status }: { content: string; title: string; status?: string }) {
  const INITIAL_LINES = 10;
  const lines = content.split('\n');
  const classified = lines.map(classifyLine);
  const errorLines = classified.reduce<number[]>((acc, l, i) => { if (l === 'error' || l === 'warn') acc.push(i); return acc; }, []);

  const [expanded, setExpanded] = useState(false);
  const visibleLines = expanded ? lines : lines.slice(0, INITIAL_LINES);
  const scrollRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);

  // Sync minimap thumb scroll
  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    const map = mapRef.current;
    if (!el || !map) return;
    const ratio = el.scrollTop / (el.scrollHeight - el.clientHeight || 1);
    const thumbTop = ratio * (map.clientHeight - 24);
    const thumb = map.querySelector<HTMLDivElement>('.map-thumb');
    if (thumb) thumb.style.top = `${thumbTop}px`;
  }, []);

  // Click on minimap → scroll terminal
  const onMapClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const map = mapRef.current;
    const el = scrollRef.current;
    if (!map || !el) return;
    const rect = map.getBoundingClientRect();
    const ratio = (e.clientY - rect.top) / rect.height;
    el.scrollTop = ratio * (el.scrollHeight - el.clientHeight);
  }, []);

  const scrollToLine = (lineIdx: number) => {
    const el = scrollRef.current;
    if (!el) return;
    const lineHeight = 20;
    el.scrollTop = lineIdx * lineHeight - el.clientHeight / 2;
  };

  const getStatusDot = (s?: string) => {
    if (!s) return 'bg-gray-400';
    if (s === 'success' || s === 'complete') return 'bg-green-400';
    if (s === 'failed' || s === 'failure') return 'bg-red-400';
    return 'bg-yellow-400';
  };

  return (
    <div className="bg-gray-900 rounded-lg overflow-hidden border border-gray-700">
      {/* Title bar */}
      <div className="flex items-center justify-between px-4 py-2 bg-gray-800 border-b border-gray-700">
        <div className="flex items-center gap-2">
          <span className={`w-2.5 h-2.5 rounded-full ${getStatusDot(status)}`} />
          <span className="text-xs text-gray-300 font-mono">{title}</span>
          {errorLines.length > 0 && (
            <span className="ml-2 px-1.5 py-0.5 bg-red-900 text-red-300 text-xs rounded">
              {errorLines.length} issue{errorLines.length > 1 ? 's' : ''}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-gray-500">{lines.length} lines</span>
          {lines.length > INITIAL_LINES && (
            <button
              onClick={() => setExpanded(e => !e)}
              className="text-xs text-blue-400 hover:text-blue-300 transition"
            >
              {expanded ? '▲ Show less' : `▼ Show all ${lines.length} lines`}
            </button>
          )}
        </div>
      </div>

      {/* Terminal + Minimap */}
      <div className="flex">
        {/* Scrollable terminal */}
        <div
          ref={scrollRef}
          onScroll={onScroll}
          className="flex-1 overflow-y-auto font-mono text-xs leading-5"
          style={{ maxHeight: expanded ? '480px' : `${INITIAL_LINES * 20 + 16}px`, minHeight: '80px' }}
        >
          <table className="w-full border-collapse">
            <tbody>
              {visibleLines.map((line, i) => {
                const level = classified[i];
                return (
                  <tr
                    key={i}
                    className={`hover:bg-gray-800 ${
                      level === 'error' ? 'bg-red-950/30' :
                      level === 'warn'  ? 'bg-yellow-950/20' : ''
                    }`}
                  >
                    <td className="select-none text-right pr-3 pl-2 text-gray-600 w-10 border-r border-gray-800">
                      {i + 1}
                    </td>
                    <td className={`pl-3 pr-2 whitespace-pre-wrap break-all ${LINE_COLORS[level]}`}>
                      {level === 'error' && <span className="mr-1 text-red-500">●</span>}
                      {level === 'warn'  && <span className="mr-1 text-yellow-500">◆</span>}
                      {line || ' '}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!expanded && lines.length > INITIAL_LINES && (
            <div
              className="text-center py-2 text-xs text-gray-500 cursor-pointer hover:text-blue-400 border-t border-gray-800"
              onClick={() => setExpanded(true)}
            >
              ↓ {lines.length - INITIAL_LINES} more lines — click to expand
            </div>
          )}
        </div>

        {/* Minimap */}
        {expanded && lines.length > 20 && (
          <div
            ref={mapRef}
            onClick={onMapClick}
            className="relative w-5 flex-shrink-0 bg-gray-950 cursor-pointer border-l border-gray-800"
            title="Click to navigate"
          >
            {/* Issue markers */}
            {lines.map((_, i) => {
              const color = MAP_COLORS[classified[i]];
              if (color === 'transparent') return null;
              const top = (i / lines.length) * 100;
              return (
                <div
                  key={i}
                  onClick={e => { e.stopPropagation(); scrollToLine(i); }}
                  style={{ top: `${top}%`, backgroundColor: color }}
                  className="absolute left-0 right-0 h-0.5 opacity-80 hover:opacity-100"
                  title={`Line ${i + 1}: ${lines[i].slice(0, 60)}`}
                />
              );
            })}
            {/* Scroll thumb */}
            <div
              className="map-thumb absolute left-0 right-0 h-6 bg-white/10 rounded pointer-events-none"
              style={{ top: 0 }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

const AI = axios.create({ baseURL: 'http://localhost:8000' });

interface Prediction {
  will_fail: boolean;
  failure_probability: number;
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH';
  confidence: string;
  risk_factors: string[];
  recommendation: string;
}

interface AnomalyItem {
  type: string;
  severity: string;
  message: string;
}

interface AnomalyReport {
  total_anomalies: number;
  anomalies: AnomalyItem[];
}

interface LogAnalysis {
  error_type?: string;
  severity?: string;
  summary?: string;
  possible_causes?: string[];
  troubleshooting_steps?: string[];
  matched_patterns?: { pattern: string; description: string }[];
}

interface ModelStats {
  total_metrics: number;
  data_sources: {
    backend_real_data: number;
    synthetic_seed_data: number;
  };
  status_distribution: {
    success: number;
    failure: number;
    failure_rate: number;
  };
  ready_for_training: boolean;
}

interface RealtimeStatus {
  running: boolean;
  last_sync_time: string | null;
  sync_interval_seconds: number;
}

interface Rerun {
  _id: string;
  status: string;
  outputLog: string;
  triggeredBy: string;
  triggerSource: string;
  startedAt: string;
  completedAt: string;
  createdAt: string;
}

interface AISuggestion {
  error_classification: {
    error_type: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    category: string;
  };
  root_cause_analysis: {
    primary_cause: string;
    contributing_factors: string[];
    confidence_score: number;
  };
  immediate_fixes: {
    priority: 'high' | 'medium' | 'low';
    action: string;
    description: string;
    estimated_time: string;
  }[];
  prevention_strategies: {
    strategy: string;
    implementation: string;
    long_term_benefit: string;
  }[];
  monitoring_recommendations: string[];
}

interface Log {
  runId: string;
  status: string;
  shortMessage: string;
  fullLog: string;
  createdAt: string;
}

interface Monitor {
  name: string;
  jobId: string;
  command: string;
  schedule: string;
  lastPingTime: string;
  lastPingStatus: string;
}

export default function MonitorDetails() {
  const { jobId } = useParams();
  const [monitor, setMonitor] = useState<Monitor | null>(null);
  const [logs, setLogs] = useState<Log[]>([]);
  const [latestLog, setLatestLog] = useState<Log | null>(null);
  const [selectedLog, setSelectedLog] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [reruns, setReruns] = useState<Rerun[]>([]);
  const [rerunning, setRerunning] = useState(false);
  const [selectedRerun, setSelectedRerun] = useState<string | null>(null);
  const [prediction, setPrediction] = useState<Prediction | null>(null);
  const [predLoading, setPredLoading] = useState(false);
  const [anomaly, setAnomaly] = useState<AnomalyReport | null>(null);
  const [anomalyLoading, setAnomalyLoading] = useState(false);
  const [logAnalysis, setLogAnalysis] = useState<LogAnalysis | null>(null);
  const [logLoading, setLogLoading] = useState(false);
  const [modelStats, setModelStats] = useState<ModelStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<AISuggestion | null>(null);
  const [suggestionLoading, setSuggestionLoading] = useState(false);
  const [showSuggestionModal, setShowSuggestionModal] = useState(false);
  const [analyzedLog, setAnalyzedLog] = useState<Log | null>(null);
  const axiosWithAuth = useAxiosWithAuth();
  const navigate = useNavigate();

  useEffect(() => {
    fetchMonitorDetails();
    fetchReruns();
  }, [jobId, page]);

  const runAI = async (mon: Monitor, latest: Log | null, history: Log[]) => {
    setPredLoading(true);
    try {
      const failures = history.filter(l => l.status === 'failed' || l.status === 'failure');
      let consecutive = 0;
      for (const l of history) {
        if (l.status === 'failed' || l.status === 'failure') consecutive++; else break;
      }
      const r = await AI.post('/predict', {
        job_id: mon.jobId,
        job_name: mon.name,
        org_id: 'default',
        execution_time: 60,
        cpu_usage: 50,
        memory_usage: 50,
        retry_count: 0,
        previous_failures: failures.length,
        consecutive_failures: consecutive,
        last_run_status: (latest?.status === 'failed' || latest?.status === 'failure') ? 1 : 0,
        failure_rate_7d: history.length ? failures.length / history.length : 0,
      });
      setPrediction(r.data);
    } catch { }
    finally { setPredLoading(false); }

    setAnomalyLoading(true);
    try {
      const r = await AI.get(`/anomaly/report/${encodeURIComponent(mon.name)}?hours=24`);
      setAnomaly(r.data);
    } catch { }
    finally { setAnomalyLoading(false); }

    const isFailed = latest?.status === 'failed' || latest?.status === 'failure';
    const logText = latest?.fullLog || latest?.shortMessage;
    if (isFailed && logText) {
      setLogLoading(true);
      try {
        const r = await AI.post('/analyze', { log_message: logText, job_id: mon.jobId, job_name: mon.name });
        setLogAnalysis(r.data);
      } catch { }
      finally { setLogLoading(false); }
    }

    // --- Model Stats ---
    setStatsLoading(true);
    try {
      const [statsR, realtimeR] = await Promise.all([
        AI.get('/sync/stats'),
        AI.get('/sync/realtime/status')
      ]);
      setModelStats(statsR.data);
      setRealtimeStatus(realtimeR.data);
    } catch { }
    finally { setStatsLoading(false); }
  };

  const fetchReruns = async () => {
    try {
      const res = await axiosWithAuth.get(`/rerun/reruns/${jobId}`);
      setReruns(res.data.data || []);
    } catch {
      // non-critical
    }
  };

  const triggerSync = async () => {
    setSyncing(true);
    try {
      const r = await AI.post('/sync/retrain');
      if (r.data.status === 'success') {
        toast.success(`Synced ${r.data.data_sync.metrics_ingested} metrics and retrained SGD model`);
        // Refresh model stats
        const [statsR, realtimeR] = await Promise.all([
          AI.get('/sync/stats'),
          AI.get('/sync/realtime/status')
        ]);
        setModelStats(statsR.data);
        setRealtimeStatus(realtimeR.data);
      } else {
        toast.info(r.data.message);
      }
    } catch (err: any) {
      toast.error('Sync failed: ' + (err.response?.data?.detail || err.message));
    } finally {
      setSyncing(false);
    }
  };

  const triggerRerun = async () => {
    if (!monitor) return;
    setRerunning(true);
    try {
      const apiKeyRes = await axiosWithAuth.get('/apikeys');
      const apiKey = apiKeyRes.data.data?.[0]?.key;
      if (!apiKey) { toast.error('No API key found'); return; }
      await axiosWithAuth.post('/rerun/rerun-queue', {
        jobId: monitor.jobId,
        command: monitor.command,
        apiKey,
        triggeredBy: 'dashboard',
      });
      toast.success('Rerun triggered! The CLI will pick it up shortly.');
    } catch {
      toast.error('Failed to trigger rerun');
    } finally {
      setRerunning(false);
    }
  };

  const fetchMonitorDetails = async () => {
    try {
      const res = await axiosWithAuth.get(`/monitors/info/logs/${jobId}?page=${page}&limit=10`);
      const d = res.data.data;
      setMonitor(d.monitor);
      setLatestLog(d.latestLog);
      setLogs(d.paginatedLogs || []);
      setTotalPages(d.totalPages || 1);
      if (page === 1) runAI(d.monitor, d.latestLog, d.paginatedLogs || []);
    } catch (err: any) {
      toast.error('Failed to fetch monitor details');
    }
  };

  const getAISuggestions = async (logToAnalyze?: Log) => {
    const targetLog = logToAnalyze || latestLog;
    if (!monitor || !targetLog) {
      toast.info('No log data available for analysis');
      return;
    }

    setSuggestionLoading(true);
    try {
      console.log('Sending request to AI API...');
      const response = await AI.post('/error-analysis/analyze', {
        job_name: monitor.name,
        job_id: monitor.jobId,
        error_log: targetLog.fullLog || targetLog.shortMessage || 'Job completed successfully',
        command: monitor.command,
        schedule: monitor.schedule
      });
      console.log('AI API Response:', response.data);
      setAiSuggestion(response.data);
      setAnalyzedLog(targetLog);
      setShowSuggestionModal(true);
      toast.success('AI analysis completed successfully!');
    } catch (err: any) {
      console.error('AI API Error:', err);
      if (err.response?.status === 404) {
        toast.error('AI Error Analysis service not available. Please ensure the error analyzer is running.');
      } else {
        toast.error('Failed to get AI suggestions: ' + (err.response?.data?.detail || err.message));
      }
    } finally {
      setSuggestionLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'success':
      case 'complete':
        return 'bg-green-100 text-green-800';
      case 'failed':
        return 'bg-red-100 text-red-800';
      case 'running':
        return 'bg-blue-100 text-blue-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  if (!monitor) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-screen">
          <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-blue-500"></div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="p-6">
        <button onClick={() => navigate('/dashboard')} className="mb-4 text-blue-600 hover:text-blue-800 font-semibold">
          ← Back to Dashboard
        </button>

        <div className="bg-white rounded-lg shadow-md p-6 mb-6">
          <div className="flex flex-col lg:flex-row lg:justify-between lg:items-start gap-4">
            <div className="flex-1">
              <h1 className="text-2xl lg:text-3xl font-bold text-gray-800 break-all">{monitor.name}</h1>
              <p className="text-gray-500 font-mono text-sm mt-1 break-all">{monitor.jobId}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 lg:gap-3">
              <span className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap ${getStatusColor(monitor.lastPingStatus)}`}>
                {monitor.lastPingStatus || 'unknown'}
              </span>
              <button
                onClick={() => { fetchMonitorDetails(); fetchReruns(); toast.info('Refreshed'); }}
                className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-lg transition whitespace-nowrap"
              >
                ↻ Refresh
              </button>
              <button
                onClick={triggerRerun}
                disabled={rerunning}
                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg disabled:opacity-50 transition whitespace-nowrap"
              >
                {rerunning ? 'Queuing...' : '▶ Trigger Rerun'}
              </button>
              <button
                onClick={triggerSync}
                disabled={syncing}
                className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold rounded-lg disabled:opacity-50 transition whitespace-nowrap"
              >
                {syncing ? 'Training SGD...' : '🔄 SGD Retrain'}
              </button>
              {latestLog && (
                <button
                  onClick={getAISuggestions}
                  disabled={suggestionLoading}
                  className="px-3 py-1.5 bg-gradient-to-r from-purple-500 to-blue-500 hover:from-purple-600 hover:to-blue-600 text-white text-xs font-semibold rounded-lg disabled:opacity-50 transition flex items-center gap-1 whitespace-nowrap"
                >
                  {suggestionLoading ? (
                    <>
                      <div className="animate-spin h-3 w-3 border-2 border-white border-t-transparent rounded-full" />
                      Getting AI...
                    </>
                  ) : (
                    <>
                      🤖 Get AI Suggestions
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
            <div className="bg-gray-50 p-4 rounded-lg">
              <p className="text-sm text-gray-600 font-semibold">Command</p>
              <code className="text-sm text-gray-800 block mt-1">{monitor.command}</code>
            </div>
            <div className="bg-gray-50 p-4 rounded-lg">
              <p className="text-sm text-gray-600 font-semibold">Schedule</p>
              <code className="text-sm text-gray-800 block mt-1">{monitor.schedule}</code>
            </div>
            <div className="bg-gray-50 p-4 rounded-lg">
              <p className="text-sm text-gray-600 font-semibold">Last Ping</p>
              <p className="text-sm text-gray-800 mt-1">
                {monitor.lastPingTime ? moment(monitor.lastPingTime).fromNow() : 'Never'}
              </p>
            </div>
          </div>
        </div>

        {/* AI Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 mb-6">

          {/* Failure Prediction */}
          <div className="bg-white rounded-lg shadow-md p-5">
            <h2 className="text-base font-bold text-gray-800 mb-3">🤖 Failure Prediction</h2>
            {predLoading ? (
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <div className="animate-spin h-4 w-4 border-2 border-blue-500 border-t-transparent rounded-full" />
                Analyzing...
              </div>
            ) : prediction ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                    prediction.risk_level === 'HIGH' ? 'bg-red-100 text-red-700' :
                    prediction.risk_level === 'MEDIUM' ? 'bg-yellow-100 text-yellow-700' :
                    'bg-green-100 text-green-700'
                  }`}>{prediction.risk_level} RISK</span>
                  <span className="text-xs text-gray-500">{(prediction.failure_probability * 100).toFixed(0)}% probability</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full transition-all ${
                      prediction.risk_level === 'HIGH' ? 'bg-red-500' :
                      prediction.risk_level === 'MEDIUM' ? 'bg-yellow-500' : 'bg-green-500'
                    }`}
                    style={{ width: `${prediction.failure_probability * 100}%` }}
                  />
                </div>
                <ul className="text-xs text-gray-600 space-y-1">
                  {prediction.risk_factors.map((f, i) => (
                    <li key={i} className="flex gap-1"><span className="text-gray-400">•</span>{f}</li>
                  ))}
                </ul>
                <p className="text-xs text-gray-500 italic border-t pt-2">{prediction.recommendation}</p>
              </div>
            ) : (
              <p className="text-sm text-gray-400">No prediction available</p>
            )}
          </div>

          {/* Anomaly Detection */}
          <div className="bg-white rounded-lg shadow-md p-5">
            <h2 className="text-base font-bold text-gray-800 mb-3">🔍 Anomaly Detection</h2>
            {anomalyLoading ? (
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <div className="animate-spin h-4 w-4 border-2 border-blue-500 border-t-transparent rounded-full" />
                Scanning...
              </div>
            ) : anomaly ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-semibold text-gray-700">{anomaly.total_anomalies} anomalies (24h)</span>
                  {anomaly.total_anomalies === 0 && <span className="text-xs text-green-600 font-semibold">✓ All clear</span>}
                </div>
                {anomaly.anomalies.slice(0, 4).map((a, i) => (
                  <div key={i} className={`p-2 rounded text-xs border-l-4 ${
                    a.severity === 'high' ? 'border-red-500 bg-red-50' :
                    a.severity === 'medium' ? 'border-yellow-500 bg-yellow-50' :
                    'border-blue-400 bg-blue-50'
                  }`}>
                    <div className="font-semibold capitalize">{a.type.replace(/_/g, ' ')}</div>
                    <div className="text-gray-600 mt-0.5">{a.message}</div>
                  </div>
                ))}
                {anomaly.anomalies.length > 4 && (
                  <p className="text-xs text-gray-400">+{anomaly.anomalies.length - 4} more</p>
                )}
              </div>
            ) : (
              <p className="text-sm text-gray-400">No anomaly data available</p>
            )}
          </div>

          {/* Log Analysis */}
          <div className="bg-white rounded-lg shadow-md p-5">
            <div className="flex justify-between items-center mb-3">
              <h2 className="text-base font-bold text-gray-800">📋 Log Analysis</h2>
              {latestLog && (
                <button
                  onClick={getAISuggestions}
                  disabled={suggestionLoading}
                  className="px-3 py-1 bg-gradient-to-r from-purple-500 to-blue-500 hover:from-purple-600 hover:to-blue-600 text-white text-xs font-semibold rounded-lg disabled:opacity-50 transition flex items-center gap-1"
                >
                  {suggestionLoading ? (
                    <>
                      <div className="animate-spin h-3 w-3 border-2 border-white border-t-transparent rounded-full" />
                      Analyzing...
                    </>
                  ) : (
                    <>
                      🤖 Get AI Suggestions
                    </>
                  )}
                </button>
              )}
            </div>
            {logLoading ? (
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <div className="animate-spin h-4 w-4 border-2 border-blue-500 border-t-transparent rounded-full" />
                Analyzing logs...
              </div>
            ) : logAnalysis ? (
              <div className="space-y-3">
                {logAnalysis.error_type && (
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                      logAnalysis.severity === 'high' ? 'bg-red-100 text-red-700' :
                      logAnalysis.severity === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                      'bg-blue-100 text-blue-700'
                    }`}>{logAnalysis.severity?.toUpperCase()}</span>
                    <span className="text-xs font-semibold text-gray-700">{logAnalysis.error_type}</span>
                  </div>
                )}
                {logAnalysis.summary && <p className="text-xs text-gray-600">{logAnalysis.summary}</p>}
                {!!logAnalysis.possible_causes?.length && (
                  <div>
                    <p className="text-xs font-semibold text-gray-700 mb-1">Possible Causes</p>
                    <ul className="text-xs text-gray-600 space-y-0.5">
                      {logAnalysis.possible_causes.slice(0, 3).map((c, i) => (
                        <li key={i} className="flex gap-1"><span className="text-gray-400">•</span>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {!!logAnalysis.troubleshooting_steps?.length && (
                  <div>
                    <p className="text-xs font-semibold text-gray-700 mb-1">Steps to Fix</p>
                    <ol className="text-xs text-gray-600 space-y-0.5 list-decimal list-inside">
                      {logAnalysis.troubleshooting_steps.slice(0, 3).map((s, i) => <li key={i}>{s}</li>)}
                    </ol>
                  </div>
                )}
                {!!logAnalysis.matched_patterns?.length && (
                  <p className="text-xs text-gray-400 border-t pt-2">{logAnalysis.matched_patterns.length} pattern(s) matched</p>
                )}
              </div>
            ) : (latestLog?.status !== 'failed' && latestLog?.status !== 'failure') ? (
              <div className="flex items-center gap-2 text-sm text-green-600">
                <span>&#10003;</span><span>Last run succeeded — no issues to analyze</span>
              </div>
            ) : (
              <p className="text-sm text-gray-400">No log content to analyze</p>
            )}
          </div>

          {/* Model Metrics */}
          <div className="bg-white rounded-lg shadow-md p-5">
            <h2 className="text-base font-bold text-gray-800 mb-3">📊 SGD Model</h2>
            {statsLoading ? (
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <div className="animate-spin h-4 w-4 border-2 border-blue-500 border-t-transparent rounded-full" />
                Loading stats...
              </div>
            ) : modelStats ? (
              <div className="space-y-3">
                <div className="text-center">
                  <div className="text-2xl font-bold text-blue-600">{modelStats.total_metrics}</div>
                  <div className="text-xs text-gray-500">Training Samples</div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-green-50 p-2 rounded">
                    <div className="font-semibold text-green-700">{modelStats.data_sources.backend_real_data}</div>
                    <div className="text-green-600">Real Data</div>
                  </div>
                  <div className="bg-gray-50 p-2 rounded">
                    <div className="font-semibold text-gray-700">{modelStats.data_sources.synthetic_seed_data}</div>
                    <div className="text-gray-600">Synthetic</div>
                  </div>
                </div>
                <div className="border-t pt-2">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-gray-600">Success Rate</span>
                    <span className="font-semibold">{((1 - modelStats.status_distribution.failure_rate) * 100).toFixed(1)}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-1.5">
                    <div
                      className="bg-green-500 h-1.5 rounded-full"
                      style={{ width: `${(1 - modelStats.status_distribution.failure_rate) * 100}%` }}
                    />
                  </div>
                </div>
                {realtimeStatus && (
                  <div className="border-t pt-2">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-gray-600">Real-time Learning</span>
                      <span className={`font-semibold ${
                        realtimeStatus.running ? 'text-green-600' : 'text-red-600'
                      }`}>
                        {realtimeStatus.running ? '✓ Active' : '✗ Stopped'}
                      </span>
                    </div>
                    {realtimeStatus.last_sync_time && (
                      <div className="text-xs text-gray-500">
                        Last sync: {new Date(realtimeStatus.last_sync_time).toLocaleTimeString()}
                      </div>
                    )}
                  </div>
                )}
                <div className="flex items-center justify-center gap-1 text-xs">
                  {modelStats.ready_for_training ? (
                    <><span className="text-green-500">&#10003;</span><span className="text-green-600">SGD Ready</span></>
                  ) : (
                    <><span className="text-yellow-500">&#26a0;</span><span className="text-yellow-600">Need more data</span></>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-gray-400">No model stats available</p>
            )}
          </div>

        </div>

        {latestLog && (
          <div className="bg-white rounded-lg shadow-md p-6 mb-6">
            <div className="flex justify-between items-center mb-3">
              <h2 className="text-xl font-bold text-gray-800">Latest Run</h2>
              <div className="flex items-center gap-3">
                <span className={`px-3 py-1 rounded-full text-xs font-semibold ${getStatusColor(latestLog.status)}`}>
                  {latestLog.status}
                </span>
                <span className="text-sm text-gray-500">{moment(latestLog.createdAt).format('MMM DD, YYYY HH:mm')}</span>
              </div>
            </div>
            <LogViewer
              content={latestLog.fullLog || latestLog.shortMessage || '(no output)'}
              title={`run · ${latestLog.runId}`}
              status={latestLog.status}
            />
          </div>
        )}

        <div className="bg-white rounded-lg shadow-md p-6">
          <h2 className="text-xl font-bold text-gray-800 mb-4">Run History</h2>
          <div className="space-y-3">
            {logs.map((log) => (
              <div
                key={log.runId}
                className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition cursor-pointer"
                onClick={() => setSelectedLog(selectedLog === log.runId ? null : log.runId)}
              >
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <span className={`px-3 py-1 rounded-full text-xs font-semibold ${getStatusColor(log.status)}`}>
                      {log.status}
                    </span>
                    <span className="text-sm text-gray-600">Run ID: {log.runId}</span>
                  </div>
                  <span className="text-sm text-gray-500">{moment(log.createdAt).format('MMM DD, HH:mm')}</span>
                </div>

                {selectedLog === log.runId && (
                  <div className="mt-3 space-y-3">
                    <LogViewer
                      content={log.fullLog || log.shortMessage || '(no output)'}
                      title={`run · ${log.runId}`}
                      status={log.status}
                    />
                    <div className="flex justify-end">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          getAISuggestions(log);
                        }}
                        disabled={suggestionLoading}
                        className="px-3 py-1 bg-gradient-to-r from-purple-500 to-blue-500 hover:from-purple-600 hover:to-blue-600 text-white text-xs font-semibold rounded-lg disabled:opacity-50 transition flex items-center gap-1"
                      >
                        {suggestionLoading ? (
                          <>
                            <div className="animate-spin h-3 w-3 border-2 border-white border-t-transparent rounded-full" />
                            Analyzing...
                          </>
                        ) : (
                          <>
                            🤖 Analyze This Run
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex justify-center gap-2 mt-6">
              <button
                onClick={() => setPage(page - 1)}
                disabled={page === 1}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50"
              >
                Previous
              </button>
              <span className="px-4 py-2 text-gray-700">Page {page} of {totalPages}</span>
              <button
                onClick={() => setPage(page + 1)}
                disabled={page === totalPages}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50"
              >
                Next
              </button>
            </div>
          )}
        </div>

        {reruns.length > 0 && (
          <div className="bg-white rounded-lg shadow-md p-6 mt-6">
            <h2 className="text-xl font-bold text-gray-800 mb-4">Rerun History</h2>
            <div className="space-y-3">
              {reruns.map((r) => (
                <div
                  key={r._id}
                  className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition cursor-pointer"
                  onClick={() => setSelectedRerun(selectedRerun === r._id ? null : r._id)}
                >
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-3">
                      <span className={`px-3 py-1 rounded-full text-xs font-semibold ${getStatusColor(r.status)}`}>
                        {r.status}
                      </span>
                      <span className="text-xs text-gray-500 capitalize">{r.triggerSource}</span>
                      {r.triggeredBy && r.triggeredBy !== 'manual' && (
                        <span className="text-xs text-gray-400">by {r.triggeredBy}</span>
                      )}
                    </div>
                    <div className="text-right text-xs text-gray-500">
                      <div>{moment(r.startedAt).format('MMM DD, HH:mm')}</div>
                      <div>{moment(r.completedAt).diff(moment(r.startedAt), 'seconds')}s</div>
                    </div>
                  </div>
                  {selectedRerun === r._id && (
                    <div className="mt-3 space-y-3">
                      <LogViewer
                        content={r.outputLog || 'No output'}
                        title={`rerun · ${r._id.slice(-8)}`}
                        status={r.status}
                      />
                        <div className="flex justify-end">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              const tempLog = {
                                runId: r._id,
                                status: r.status,
                                shortMessage: r.outputLog || 'No output',
                                fullLog: r.outputLog || 'No output',
                                createdAt: r.completedAt
                              };
                              getAISuggestions(tempLog);
                            }}
                            disabled={suggestionLoading}
                            className="px-3 py-1 bg-gradient-to-r from-purple-500 to-blue-500 hover:from-purple-600 hover:to-blue-600 text-white text-xs font-semibold rounded-lg disabled:opacity-50 transition flex items-center gap-1"
                          >
                            {suggestionLoading ? (
                              <>
                                <div className="animate-spin h-3 w-3 border-2 border-white border-t-transparent rounded-full" />
                                Analyzing...
                              </>
                            ) : (
                              <>
                                🤖 Analyze This Rerun
                              </>
                            )}
                          </button>
                        </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* AI Suggestions Modal */}
        {showSuggestionModal && aiSuggestion && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
              <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex justify-between items-center">
                <div>
                  <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                    🤖 AI-Powered Error Analysis
                  </h2>
                  <p className="text-sm text-gray-500 mt-1">
                    Intelligent suggestions for {monitor?.name}
                    {analyzedLog && (
                      <span className="ml-2 px-2 py-1 bg-blue-100 text-blue-800 rounded text-xs">
                        Run: {analyzedLog.runId} • {moment(analyzedLog.createdAt).format('MMM DD, HH:mm')}
                      </span>
                    )}
                  </p>
                </div>
                <button
                  onClick={() => setShowSuggestionModal(false)}
                  className="text-gray-400 hover:text-gray-600 text-2xl font-bold"
                >
                  ×
                </button>
              </div>
              
              <div className="p-6 space-y-6">
                {/* Error Classification */}
                <div className="bg-gradient-to-r from-red-50 to-orange-50 border border-red-200 rounded-lg p-4">
                  <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                    🔍 Error Classification
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <p className="text-sm text-gray-600">Error Type</p>
                      <p className="font-semibold text-gray-900">{aiSuggestion.error_classification.error_type}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Severity</p>
                      <span className={`px-2 py-1 rounded-full text-xs font-bold ${
                        aiSuggestion.error_classification.severity === 'critical' ? 'bg-red-100 text-red-800' :
                        aiSuggestion.error_classification.severity === 'high' ? 'bg-orange-100 text-orange-800' :
                        aiSuggestion.error_classification.severity === 'medium' ? 'bg-yellow-100 text-yellow-800' :
                        'bg-blue-100 text-blue-800'
                      }`}>
                        {aiSuggestion.error_classification.severity.toUpperCase()}
                      </span>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Category</p>
                      <p className="font-semibold text-gray-900">{aiSuggestion.error_classification.category}</p>
                    </div>
                  </div>
                </div>

                {/* Root Cause Analysis */}
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                    🎯 Root Cause Analysis
                    <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded-full">
                      {(aiSuggestion.root_cause_analysis.confidence_score * 100).toFixed(0)}% confidence
                    </span>
                  </h3>
                  <div className="space-y-3">
                    <div>
                      <p className="text-sm font-semibold text-gray-700">Primary Cause</p>
                      <p className="text-gray-900">{aiSuggestion.root_cause_analysis.primary_cause}</p>
                    </div>
                    {aiSuggestion.root_cause_analysis.contributing_factors.length > 0 && (
                      <div>
                        <p className="text-sm font-semibold text-gray-700 mb-2">Contributing Factors</p>
                        <ul className="space-y-1">
                          {aiSuggestion.root_cause_analysis.contributing_factors.map((factor, i) => (
                            <li key={i} className="flex items-start gap-2 text-gray-700">
                              <span className="text-blue-500 mt-1">•</span>
                              <span>{factor}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>

                {/* Immediate Fixes */}
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                    ⚡ Immediate Fixes
                  </h3>
                  <div className="space-y-3">
                    {aiSuggestion.immediate_fixes.map((fix, i) => (
                      <div key={i} className="bg-white border border-green-200 rounded-lg p-3">
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="font-semibold text-gray-900">{fix.action}</h4>
                          <div className="flex items-center gap-2">
                            <span className={`px-2 py-1 rounded-full text-xs font-bold ${
                              fix.priority === 'high' ? 'bg-red-100 text-red-800' :
                              fix.priority === 'medium' ? 'bg-yellow-100 text-yellow-800' :
                              'bg-blue-100 text-blue-800'
                            }`}>
                              {fix.priority.toUpperCase()}
                            </span>
                            <span className="text-xs text-gray-500">{fix.estimated_time}</span>
                          </div>
                        </div>
                        <p className="text-gray-700 text-sm">{fix.description}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Prevention Strategies */}
                <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                  <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                    🛡️ Prevention Strategies
                  </h3>
                  <div className="space-y-3">
                    {aiSuggestion.prevention_strategies.map((strategy, i) => (
                      <div key={i} className="bg-white border border-purple-200 rounded-lg p-3">
                        <h4 className="font-semibold text-gray-900 mb-2">{strategy.strategy}</h4>
                        <div className="space-y-2">
                          <div>
                            <p className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Implementation</p>
                            <p className="text-gray-700 text-sm">{strategy.implementation}</p>
                          </div>
                          <div>
                            <p className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Long-term Benefit</p>
                            <p className="text-gray-700 text-sm">{strategy.long_term_benefit}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Monitoring Recommendations */}
                {aiSuggestion.monitoring_recommendations.length > 0 && (
                  <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                    <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                      📊 Monitoring Recommendations
                    </h3>
                    <ul className="space-y-2">
                      {aiSuggestion.monitoring_recommendations.map((rec, i) => (
                        <li key={i} className="flex items-start gap-2 text-gray-700">
                          <span className="text-gray-400 mt-1">•</span>
                          <span className="text-sm">{rec}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
              
              <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-4 flex justify-end">
                <button
                  onClick={() => setShowSuggestionModal(false)}
                  className="px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}