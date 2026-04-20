import { useState } from 'react';
import { toast } from 'react-toastify';
import axios from 'axios';
import Layout from '../components/Layout';

const AI_URL = 'http://localhost:8000';

const SEV_STYLE: Record<string, string> = {
  CRITICAL: 'bg-red-600 text-white',
  HIGH:     'bg-orange-500 text-white',
  MEDIUM:   'bg-yellow-400 text-gray-900',
  LOW:      'bg-blue-400 text-white',
};

const SEV_BORDER: Record<string, string> = {
  CRITICAL: 'border-red-300 bg-red-50',
  HIGH:     'border-orange-300 bg-orange-50',
  MEDIUM:   'border-yellow-300 bg-yellow-50',
  LOW:      'border-blue-300 bg-blue-50',
};

interface ErrorMatch {
  category: string;
  severity: string;
  possible_causes: string[];
  troubleshooting_steps: string[];
}

interface AISuggestion {
  error_type: string;
  severity: string;
  summary: string;
  possible_causes: string[];
  troubleshooting_steps: string[];
  prevention_tips: string[];
}

interface AnalysisResult {
  analyzed_at: string;
  job_id: string | null;
  job_name: string | null;
  log_message: string;
  identified: boolean;
  error_count: number;
  top_severity: string;
  errors: ErrorMatch[];
  immediate_actions: string[];
  summary: string;
  ai_suggestion: AISuggestion | null;
}

const EXAMPLES = [
  'Connection timeout while connecting to Redshift',
  'Authentication failed: invalid credentials for user etl_user',
  'Out of memory: cannot allocate 4GB heap space',
  'SSL certificate expired for host warehouse.internal',
  'Table staging.orders does not exist — schema mismatch detected',
  'No space left on device while writing to /tmp/etl_staging',
];

export default function LogAnalyzer() {
  const [log, setLog]         = useState('');
  const [jobId, setJobId]     = useState('');
  const [jobName, setJobName] = useState('');
  const [result, setResult]   = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'rules' | 'ai'>('rules');

  const analyze = async () => {
    if (!log.trim()) { toast.error('Paste a log message first'); return; }
    setLoading(true);
    setResult(null);
    try {
      const res = await axios.post(`${AI_URL}/analyze`, {
        log_message: log,
        job_id:   jobId  || undefined,
        job_name: jobName || undefined,
      });
      setResult(res.data);
      setActiveTab(res.data.ai_suggestion ? 'ai' : 'rules');
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Analysis failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Layout>
      <div className="p-6 bg-slate-100 min-h-screen">

        {/* Header */}
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Log Analyzer</h1>
          <p className="text-gray-500 text-sm mt-1">
            Rule-based pattern matching + Gemini AI — paste any ETL error log
          </p>
        </div>

        {/* Input panel */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 mb-6">
          <div className="flex gap-3 mb-3">
            <div className="flex-1">
              <label className="text-xs font-semibold text-gray-500 mb-1 block">Job ID (optional)</label>
              <input
                value={jobId}
                onChange={e => setJobId(e.target.value)}
                placeholder="job_001"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
            </div>
            <div className="flex-1">
              <label className="text-xs font-semibold text-gray-500 mb-1 block">Job Name (optional)</label>
              <input
                value={jobName}
                onChange={e => setJobName(e.target.value)}
                placeholder="etl_orders"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
            </div>
          </div>

          <label className="text-xs font-semibold text-gray-500 mb-1 block">Error Log *</label>
          <textarea
            value={log}
            onChange={e => setLog(e.target.value)}
            rows={4}
            placeholder="Paste your ETL error log here…"
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none"
          />

          {/* Example chips */}
          <div className="flex flex-wrap gap-2 mt-3 mb-4">
            <span className="text-xs text-gray-400 font-medium self-center">Examples:</span>
            {EXAMPLES.map(ex => (
              <button
                key={ex}
                onClick={() => setLog(ex)}
                className="text-xs bg-gray-100 hover:bg-indigo-100 hover:text-indigo-700 text-gray-600 px-2.5 py-1 rounded-full transition"
              >
                {ex.slice(0, 40)}{ex.length > 40 ? '…' : ''}
              </button>
            ))}
          </div>

          <button
            onClick={analyze}
            disabled={loading}
            className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg disabled:opacity-50 transition"
          >
            {loading ? 'Analyzing…' : '🔍 Analyze Log'}
          </button>
        </div>

        {/* Results */}
        {result && (
          <div className="space-y-4">

            {/* Summary bar */}
            <div className={`rounded-xl border p-4 flex flex-wrap items-center gap-4 ${
              result.identified ? SEV_BORDER[result.top_severity] || 'border-gray-200 bg-white' : 'border-gray-200 bg-white'
            }`}>
              <span className={`text-xs font-bold px-3 py-1 rounded-full ${
                result.identified ? SEV_STYLE[result.top_severity] || 'bg-gray-400 text-white' : 'bg-gray-300 text-gray-700'
              }`}>
                {result.top_severity}
              </span>
              <p className="text-sm font-semibold text-gray-800 flex-1">{result.summary}</p>
              <span className="text-xs text-gray-400">
                {new Date(result.analyzed_at).toLocaleTimeString()}
              </span>
            </div>

            {/* Tabs */}
            <div className="flex gap-1 bg-gray-200 rounded-lg p-1 w-fit">
              <button
                onClick={() => setActiveTab('rules')}
                className={`px-4 py-1.5 text-sm font-semibold rounded-md transition ${
                  activeTab === 'rules' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                📋 Rule-based ({result.error_count})
              </button>
              <button
                onClick={() => setActiveTab('ai')}
                className={`px-4 py-1.5 text-sm font-semibold rounded-md transition ${
                  activeTab === 'ai' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                ✨ Gemini AI {!result.ai_suggestion && '(no key)'}
              </button>
            </div>

            {/* Rule-based tab */}
            {activeTab === 'rules' && (
              <div className="space-y-4">
                {/* Immediate actions */}
                {result.immediate_actions.length > 0 && (
                  <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
                    <p className="text-sm font-bold text-gray-700 mb-3">⚡ Immediate Actions</p>
                    <ol className="space-y-2">
                      {result.immediate_actions.map((a, i) => (
                        <li key={i} className="flex gap-3 text-sm text-gray-700">
                          <span className="shrink-0 w-5 h-5 bg-indigo-100 text-indigo-700 rounded-full flex items-center justify-center text-xs font-bold">
                            {i + 1}
                          </span>
                          {a}
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {/* Per-pattern cards */}
                {result.errors.map((err, i) => (
                  <div key={i} className={`rounded-xl border p-5 ${SEV_BORDER[err.severity] || 'border-gray-200 bg-white'}`}>
                    <div className="flex items-center gap-2 mb-4">
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${SEV_STYLE[err.severity]}`}>
                        {err.severity}
                      </span>
                      <span className="text-sm font-bold text-gray-800">{err.category.replace(/_/g, ' ')}</span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Possible Causes</p>
                        <ul className="space-y-1.5">
                          {err.possible_causes.map((c, j) => (
                            <li key={j} className="flex gap-2 text-sm text-gray-700">
                              <span className="text-red-400 shrink-0 mt-0.5">•</span>{c}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Troubleshooting Steps</p>
                        <ol className="space-y-1.5">
                          {err.troubleshooting_steps.map((s, j) => (
                            <li key={j} className="flex gap-2 text-sm text-gray-700">
                              <span className="shrink-0 text-indigo-500 font-bold">{j + 1}.</span>{s}
                            </li>
                          ))}
                        </ol>
                      </div>
                    </div>
                  </div>
                ))}

                {result.errors.length === 0 && (
                  <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
                    <p className="text-gray-500">No rule-based patterns matched. Check the Gemini AI tab.</p>
                  </div>
                )}
              </div>
            )}

            {/* Gemini AI tab */}
            {activeTab === 'ai' && (
              result.ai_suggestion ? (
                <div className="space-y-4">
                  {/* AI summary */}
                  <div className={`rounded-xl border p-5 ${SEV_BORDER[result.ai_suggestion.severity] || 'border-gray-200 bg-white'}`}>
                    <div className="flex items-center gap-2 mb-3">
                      <span className="text-lg">✨</span>
                      <span className="text-sm font-bold text-gray-800">
                        {result.ai_suggestion.error_type.replace(/_/g, ' ')}
                      </span>
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-full ml-auto ${SEV_STYLE[result.ai_suggestion.severity]}`}>
                        {result.ai_suggestion.severity}
                      </span>
                    </div>
                    <p className="text-sm text-gray-700 italic">"{result.ai_suggestion.summary}"</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Causes */}
                    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
                      <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-3">Possible Causes</p>
                      <ul className="space-y-2">
                        {result.ai_suggestion.possible_causes.map((c, i) => (
                          <li key={i} className="flex gap-2 text-sm text-gray-700">
                            <span className="text-red-400 shrink-0 mt-0.5">•</span>{c}
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Prevention */}
                    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
                      <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-3">Prevention Tips</p>
                      <ul className="space-y-2">
                        {result.ai_suggestion.prevention_tips.map((t, i) => (
                          <li key={i} className="flex gap-2 text-sm text-gray-700">
                            <span className="text-green-500 shrink-0 mt-0.5">✓</span>{t}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Steps */}
                  <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
                    <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-3">Troubleshooting Steps</p>
                    <ol className="space-y-2">
                      {result.ai_suggestion.troubleshooting_steps.map((s, i) => (
                        <li key={i} className="flex gap-3 text-sm text-gray-700">
                          <span className="shrink-0 w-6 h-6 bg-indigo-100 text-indigo-700 rounded-full flex items-center justify-center text-xs font-bold">
                            {i + 1}
                          </span>
                          {s}
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-10 text-center">
                  <p className="text-3xl mb-3">🔑</p>
                  <p className="text-gray-600 font-semibold">Gemini API key not configured</p>
                  <p className="text-gray-400 text-sm mt-2">
                    Set <code className="bg-gray-100 px-1 rounded">GEMINI_API_KEY</code> in{' '}
                    <code className="bg-gray-100 px-1 rounded">ai_module/.env</code> to enable AI suggestions
                  </p>
                </div>
              )
            )}
          </div>
        )}

        {/* Empty state */}
        {!result && !loading && (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-16 text-center">
            <p className="text-5xl mb-4">📋</p>
            <p className="text-gray-600 font-semibold text-lg">Paste an error log and click Analyze</p>
            <p className="text-gray-400 text-sm mt-2">
              Supports 12 error patterns · Gemini AI suggestions when API key is set
            </p>
          </div>
        )}
      </div>
    </Layout>
  );
}
