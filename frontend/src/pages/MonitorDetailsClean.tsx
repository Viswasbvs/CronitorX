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
  const [aiSuggestion, setAiSuggestion] = useState<AISuggestion | null>(null);
  const [suggestionLoading, setSuggestionLoading] = useState(false);
  const [showSuggestionModal, setShowSuggestionModal] = useState(false);
  const axiosWithAuth = useAxiosWithAuth();
  const navigate = useNavigate();

  useEffect(() => {
    fetchMonitorDetails();
  }, [jobId]);

  const fetchMonitorDetails = async () => {
    try {
      const res = await axiosWithAuth.get(`/monitors/info/logs/${jobId}?page=1&limit=10`);
      const d = res.data.data;
      setMonitor(d.monitor);
      setLatestLog(d.latestLog);
      setLogs(d.paginatedLogs || []);
    } catch (err: any) {
      toast.error('Failed to fetch monitor details');
    }
  };

  const getAISuggestions = async () => {
    if (!monitor || !latestLog) return;
    
    const isFailed = latestLog.status === 'failed' || latestLog.status === 'failure';
    if (!isFailed) {
      toast.info('No failures to analyze - job is running successfully!');
      return;
    }

    setSuggestionLoading(true);
    try {
      console.log('Sending request to AI API...');
      const response = await AI.post('/error-analysis/analyze', {
        job_name: monitor.name,
        job_id: monitor.jobId,
        error_log: latestLog.fullLog || latestLog.shortMessage || '',
        command: monitor.command,
        schedule: monitor.schedule
      });
      console.log('AI API Response:', response.data);
      setAiSuggestion(response.data);
      setShowSuggestionModal(true);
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
          <div className="flex justify-between items-start">
            <div>
              <h1 className="text-3xl font-bold text-gray-800">{monitor.name}</h1>
              <p className="text-gray-500 font-mono mt-1">{monitor.jobId}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className={`px-4 py-2 rounded-full text-sm font-semibold ${getStatusColor(monitor.lastPingStatus)}`}>
                {monitor.lastPingStatus || 'unknown'}
              </span>
              {(latestLog?.status === 'failed' || latestLog?.status === 'failure') && (
                <button
                  onClick={getAISuggestions}
                  disabled={suggestionLoading}
                  className="px-4 py-2 bg-gradient-to-r from-purple-500 to-blue-500 hover:from-purple-600 hover:to-blue-600 text-white text-sm font-semibold rounded-lg disabled:opacity-50 transition flex items-center gap-2"
                >
                  {suggestionLoading ? (
                    <>
                      <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                      Getting AI Suggestions...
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
                    {(log.status === 'failed' || log.status === 'failure') && (
                      <div className="flex justify-end">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            const tempLog = { ...log };
                            setLatestLog(tempLog);
                            getAISuggestions();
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
                              🤖 Analyze This Failure
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* AI Suggestions Modal */}
        {showSuggestionModal && aiSuggestion && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
              <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex justify-between items-center">
                <div>
                  <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                    🤖 AI-Powered Error Analysis
                  </h2>
                  <p className="text-sm text-gray-500 mt-1">Intelligent suggestions for {monitor?.name}</p>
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