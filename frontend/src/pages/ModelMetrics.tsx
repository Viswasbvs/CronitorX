import { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import Layout from '../components/Layout';

const AI_URL = 'http://localhost:8000';

interface ModelInfo   { name: string; algorithm: string; dataset_size: number; last_trained: string }
interface Scores      { accuracy: number; precision: number; recall: number; f1_score: number; roc_auc: number }
interface PredSummary { total: number; failures: number; success: number }
interface CurvePoint  { fpr?: number; tpr?: number; recall?: number; precision?: number }
interface AlgoOption  { key: string; label: string }
interface Dataset     { total: number; train: number; validation: number; test: number; class_success: number; class_failure: number }
interface Anomaly     { precision: number; recall: number; f1_score: number; false_positive_rate: number }
interface Proactive   { mean_early_warning_lead_time_cycles: number; false_positives: number; false_negatives: number }

interface Metrics {
  model: ModelInfo;
  dataset: Dataset;
  scores: Scores;
  confusion_matrix: number[][];
  feature_importance: Record<string, number>;
  predictions_summary: PredSummary;
  anomaly_detection: Anomaly;
  proactive_prediction: Proactive;
  roc_curve: CurvePoint[];
  pr_curve: CurvePoint[];
}

interface TrainResult {
  status: string;
  message: string;
  algorithm: string;
  samples_used: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1_score: number;
  roc_auc: number;
  confusion_matrix?: number[][];
  dataset?: Dataset;
  anomaly_detection?: Anomaly;
  proactive_prediction?: Proactive;
}

/* ── SVG Line Chart ── */
function LineChart({ points, xKey, yKey, color, label }: {
  points: CurvePoint[]; xKey: string; yKey: string; color: string; label: string;
}) {
  const W = 340, H = 200, PAD = 30;
  const xs = points.map(p => PAD + (p[xKey as keyof CurvePoint] as number) * (W - PAD * 2));
  const ys = points.map(p => H - PAD - (p[yKey as keyof CurvePoint] as number) * (H - PAD * 2));
  const d  = xs.map((x, i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${ys[i].toFixed(1)}`).join(' ');
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      {ticks.map(t => (
        <g key={t}>
          <line x1={PAD} y1={H - PAD - t * (H - PAD * 2)} x2={W - PAD} y2={H - PAD - t * (H - PAD * 2)} stroke="#e5e7eb" strokeWidth="1" />
          <line x1={PAD + t * (W - PAD * 2)} y1={PAD} x2={PAD + t * (W - PAD * 2)} y2={H - PAD} stroke="#e5e7eb" strokeWidth="1" />
          <text x={PAD - 4} y={H - PAD - t * (H - PAD * 2) + 4} textAnchor="end" fontSize="9" fill="#9ca3af">{t.toFixed(2)}</text>
          <text x={PAD + t * (W - PAD * 2)} y={H - 6} textAnchor="middle" fontSize="9" fill="#9ca3af">{t.toFixed(2)}</text>
        </g>
      ))}
      <line x1={PAD} y1={H - PAD} x2={W - PAD} y2={PAD} stroke="#d1d5db" strokeWidth="1" strokeDasharray="4 3" />
      <path d={d} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" />
      <line x1={PAD} y1={PAD} x2={PAD} y2={H - PAD} stroke="#6b7280" strokeWidth="1.5" />
      <line x1={PAD} y1={H - PAD} x2={W - PAD} y2={H - PAD} stroke="#6b7280" strokeWidth="1.5" />
      <text x={W / 2} y={H - 2} textAnchor="middle" fontSize="10" fill="#6b7280">{label}</text>
    </svg>
  );
}

/* ── Confusion Matrix Heatmap ── */
function ConfusionMatrix({ matrix }: { matrix: number[][] }) {
  const labels    = ['Predicted Success', 'Predicted Failure'];
  const rowLabels = ['Actual Success', 'Actual Failure'];
  const max       = Math.max(...matrix.flat());
  const total     = matrix.flat().reduce((a, b) => a + b, 0);
  const bgColor   = (v: number) => {
    const r = v / max;
    if (r < 0.25) return '#dbeafe';
    if (r < 0.5)  return '#93c5fd';
    if (r < 0.75) return '#3b82f6';
    return '#1d4ed8';
  };
  return (
    <div className="overflow-x-auto">
      <table className="mx-auto border-collapse text-sm">
        <thead>
          <tr>
            <th className="p-2" />
            {labels.map(l => <th key={l} className="p-3 text-xs font-semibold text-gray-500">{l}</th>)}
          </tr>
        </thead>
        <tbody>
          {matrix.map((row, i) => (
            <tr key={i}>
              <td className="p-3 text-xs font-semibold text-gray-500 text-right">{rowLabels[i]}</td>
              {row.map((v, j) => (
                <td key={j} className="p-0">
                  <div className="w-28 h-20 flex flex-col items-center justify-center rounded-lg m-1 font-bold text-lg"
                    style={{ background: bgColor(v), color: v / max >= 0.5 ? '#fff' : '#1e3a5f' }}>
                    {v.toLocaleString()}
                    <span className="text-xs font-normal opacity-75 mt-0.5">{((v / total) * 100).toFixed(1)}%</span>
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ── Feature Importance Bar Chart ── */
function FeatureChart({ data }: { data: Record<string, number> }) {
  const sorted = Object.entries(data).sort((a, b) => b[1] - a[1]);
  const max    = sorted[0]?.[1] || 1;
  return (
    <div className="space-y-2">
      {sorted.map(([feat, val]) => (
        <div key={feat} className="flex items-center gap-3">
          <span className="text-xs text-gray-500 w-44 text-right truncate">{feat.replace(/_/g, ' ')}</span>
          <div className="flex-1 bg-gray-100 rounded-full h-4 overflow-hidden">
            <div className="h-4 rounded-full bg-indigo-500 transition-all" style={{ width: `${(val / max) * 100}%` }} />
          </div>
          <span className="text-xs font-semibold text-gray-700 w-12">{(val * 100).toFixed(1)}%</span>
        </div>
      ))}
    </div>
  );
}

/* ── Training Summary Modal ── */
function TrainSummaryModal({ result, onClose }: { result: TrainResult; onClose: () => void }) {
  const cm = result.confusion_matrix;
  const ds = result.dataset;
  const ad = result.anomaly_detection;
  const pp = result.proactive_prediction;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-100">
          <div>
            <h2 className="text-xl font-bold text-gray-900">✅ Training Complete</h2>
            <p className="text-sm text-gray-500 mt-0.5">{result.message}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">&times;</button>
        </div>

        <div className="p-5 space-y-5">
          {/* Algorithm + Samples */}
          <div className="flex gap-3">
            <div className="flex-1 bg-indigo-50 rounded-lg p-3 text-center border border-indigo-100">
              <p className="text-xs text-gray-500">Algorithm</p>
              <p className="font-bold text-indigo-700 mt-0.5">{result.algorithm.replace(/_/g, ' ').toUpperCase()}</p>
            </div>
            <div className="flex-1 bg-gray-50 rounded-lg p-3 text-center border border-gray-100">
              <p className="text-xs text-gray-500">Samples Used</p>
              <p className="font-bold text-gray-900 mt-0.5">{result.samples_used.toLocaleString()}</p>
            </div>
          </div>

          {/* Dataset Split */}
          {ds && (
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Dataset Split</p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Train (70%)',  value: ds.train.toLocaleString(),      cls: 'bg-blue-50 border-blue-100'   },
                  { label: 'Val (15%)',    value: ds.validation.toLocaleString(), cls: 'bg-indigo-50 border-indigo-100' },
                  { label: 'Test (15%)',   value: ds.test.toLocaleString(),       cls: 'bg-purple-50 border-purple-100' },
                ].map(c => (
                  <div key={c.label} className={`${c.cls} rounded-lg p-2.5 border text-center`}>
                    <p className="text-xs text-gray-500">{c.label}</p>
                    <p className="font-bold text-gray-900">{c.value}</p>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2 mt-2">
                <div className="bg-green-50 border border-green-100 rounded-lg p-2.5 text-center">
                  <p className="text-xs text-gray-500">Class Success (0)</p>
                  <p className="font-bold text-green-700">{ds.class_success.toLocaleString()}</p>
                </div>
                <div className="bg-red-50 border border-red-100 rounded-lg p-2.5 text-center">
                  <p className="text-xs text-gray-500">Class Failure (1)</p>
                  <p className="font-bold text-red-600">{ds.class_failure.toLocaleString()}
                    <span className="text-xs font-normal text-gray-400 ml-1">
                      ({((ds.class_failure / ds.total) * 100).toFixed(1)}%)
                    </span>
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* KPI Scores */}
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Model Performance</p>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {[
                { label: 'Accuracy',  value: result.accuracy,  color: 'text-blue-700',   bg: 'bg-blue-50 border-blue-100'   },
                { label: 'Precision', value: result.precision, color: 'text-green-700',  bg: 'bg-green-50 border-green-100'  },
                { label: 'Recall',    value: result.recall,    color: 'text-yellow-700', bg: 'bg-yellow-50 border-yellow-100' },
                { label: 'F1 Score',  value: result.f1_score,  color: 'text-purple-700', bg: 'bg-purple-50 border-purple-100' },
                { label: 'ROC-AUC',   value: result.roc_auc,   color: 'text-pink-700',   bg: 'bg-pink-50 border-pink-100'   },
              ].map(c => (
                <div key={c.label} className={`${c.bg} rounded-lg p-2.5 border text-center`}>
                  <p className="text-xs text-gray-500">{c.label}</p>
                  <p className={`text-lg font-bold ${c.color}`}>{(c.value * 100).toFixed(1)}%</p>
                </div>
              ))}
            </div>
          </div>

          {/* Confusion Matrix */}
          {cm && (
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Confusion Matrix (Test Set)</p>
              <ConfusionMatrix matrix={cm} />
            </div>
          )}

          {/* Anomaly Detection */}
          {ad && (
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Anomaly Detection (Isolation Forest)</p>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { label: 'Precision', value: `${(ad.precision * 100).toFixed(1)}%` },
                  { label: 'Recall',    value: `${(ad.recall * 100).toFixed(1)}%`    },
                  { label: 'F1 Score',  value: `${(ad.f1_score * 100).toFixed(1)}%`  },
                  { label: 'FP Rate',   value: `${(ad.false_positive_rate * 100).toFixed(1)}%` },
                ].map(c => (
                  <div key={c.label} className="bg-orange-50 border border-orange-100 rounded-lg p-2.5 text-center">
                    <p className="text-xs text-gray-500">{c.label}</p>
                    <p className="font-bold text-orange-700">{c.value}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Proactive Prediction */}
          {pp && (
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Proactive Prediction</p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Early Warning', value: `${pp.mean_early_warning_lead_time_cycles} cycles` },
                  { label: 'False Positives', value: pp.false_positives.toLocaleString() },
                  { label: 'False Negatives', value: pp.false_negatives.toLocaleString() },
                ].map(c => (
                  <div key={c.label} className="bg-teal-50 border border-teal-100 rounded-lg p-2.5 text-center">
                    <p className="text-xs text-gray-500">{c.label}</p>
                    <p className="font-bold text-teal-700">{c.value}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="p-5 border-t border-gray-100">
          <button onClick={onClose}
            className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg transition">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
const KPI_CARDS = [
  { key: 'accuracy',  label: 'Accuracy',  color: 'bg-blue-50 border-blue-200',     text: 'text-blue-700'   },
  { key: 'precision', label: 'Precision', color: 'bg-green-50 border-green-200',   text: 'text-green-700'  },
  { key: 'recall',    label: 'Recall',    color: 'bg-yellow-50 border-yellow-200', text: 'text-yellow-700' },
  { key: 'f1_score',  label: 'F1 Score',  color: 'bg-purple-50 border-purple-200', text: 'text-purple-700' },
  { key: 'roc_auc',   label: 'ROC-AUC',   color: 'bg-pink-50 border-pink-200',     text: 'text-pink-700'   },
] as const;

export default function ModelMetrics() {
  const [data, setData]             = useState<Metrics | null>(null);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState('');
  const [algorithms, setAlgorithms] = useState<AlgoOption[]>([]);
  const [activeAlgo, setActiveAlgo] = useState('sgd');
  const [selectedAlgo, setSelectedAlgo] = useState('sgd');
  const [training, setTraining]         = useState(false);
  const [trainResult, setTrainResult]   = useState<TrainResult | null>(null);
  const [showModal, setShowModal]       = useState(false);

  const fetchMetrics = useCallback(() => {
    setLoading(true);
    setError('');
    axios.get(`${AI_URL}/api/model/metrics`)
      .then(r => setData(r.data))
      .catch(() => setError('Failed to load model metrics'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchMetrics();
    axios.get(`${AI_URL}/api/model/algorithms`)
      .then(r => {
        setAlgorithms(r.data.algorithms);
        setActiveAlgo(r.data.active);
        setSelectedAlgo(r.data.active);
      })
      .catch(() => {});
  }, [fetchMetrics]);

  const handleRetrain = async () => {
    setTraining(true);
    setTrainResult(null);
    try {
      const res = await axios.post(`${AI_URL}/train/algorithm`, { algorithm: selectedAlgo });
      setTrainResult(res.data);
      setShowModal(true);
      toast.success(`✅ Model retrained with ${res.data.algorithm} on ${res.data.samples_used} samples`);
      setActiveAlgo(selectedAlgo);
      // refresh metrics with new model
      fetchMetrics();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Training failed');
    } finally {
      setTraining(false);
    }
  };

  return (
    <Layout>
      {showModal && trainResult && (
        <TrainSummaryModal result={trainResult} onClose={() => setShowModal(false)} />
      )}
      <div className="p-6 bg-slate-100 min-h-screen">

        {/* Header */}
        <div className="flex justify-between items-start mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Model Metrics</h1>
            <p className="text-gray-500 text-sm mt-1">Live performance from real job data</p>
          </div>
          <button onClick={fetchMetrics} disabled={loading}
            className="px-4 py-2 text-sm bg-white border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50 transition">
            {loading ? '⟳ Refreshing…' : '⟳ Refresh'}
          </button>
        </div>

        {/* ── Retrain Panel ── */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 mb-6">
          <h2 className="text-base font-bold text-gray-800 mb-4">🔁 Retrain Model</h2>
          <div className="flex flex-wrap gap-4 items-end">
            <div>
              <p className="text-xs text-gray-500 font-medium mb-1">Algorithm</p>
              <div className="flex flex-wrap gap-2">
                {algorithms.length === 0
                  ? ['sgd', 'random_forest', 'gradient_boosting', 'logistic_regression'].map(k => (
                      <button key={k} onClick={() => setSelectedAlgo(k)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                          selectedAlgo === k ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-300 hover:border-indigo-400'
                        }`}>
                        {k.replace(/_/g, ' ')}
                      </button>
                    ))
                  : algorithms.map(a => (
                      <button key={a.key} onClick={() => setSelectedAlgo(a.key)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                          selectedAlgo === a.key ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-300 hover:border-indigo-400'
                        }`}>
                        {a.label}
                        {activeAlgo === a.key && (
                          <span className="ml-1.5 text-[10px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full">active</span>
                        )}
                      </button>
                    ))
                }
              </div>
            </div>
            <button onClick={handleRetrain} disabled={training}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg disabled:opacity-50 transition flex items-center gap-2">
              {training
                ? <><span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" /> Training…</>
                : '🚀 Retrain Now'
              }
            </button>
          </div>
        </div>

        {/* Loading / Error */}
        {loading && (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin h-10 w-10 border-4 border-indigo-500 border-t-transparent rounded-full" />
          </div>
        )}

        {error && !loading && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-8 text-center mb-6">
            <p className="text-4xl mb-3">⚠️</p>
            <p className="text-red-700 font-semibold">{error}</p>
            <p className="text-red-500 text-sm mt-1">Train the model first using the panel above</p>
          </div>
        )}

        {!loading && !error && data && (() => {
          const { model, dataset, scores, confusion_matrix, feature_importance, predictions_summary, anomaly_detection, proactive_prediction, roc_curve, pr_curve } = data;
          const failureRate = ((predictions_summary.failures / predictions_summary.total) * 100).toFixed(1);
          return (
            <>
              {/* Dataset Summary */}
              {dataset && (
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 mb-6">
                  <h2 className="text-base font-bold text-gray-800 mb-4">📊 Dataset Summary</h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    {[
                      { label: 'Total Samples',  value: dataset.total.toLocaleString(),      cls: 'bg-gray-50'   },
                      { label: 'Training (70%)', value: dataset.train.toLocaleString(),      cls: 'bg-blue-50'   },
                      { label: 'Validation (15%)', value: dataset.validation.toLocaleString(), cls: 'bg-indigo-50' },
                      { label: 'Test (15%)',     value: dataset.test.toLocaleString(),       cls: 'bg-purple-50' },
                      { label: 'Class Success',  value: dataset.class_success.toLocaleString(), cls: 'bg-green-50'  },
                      { label: 'Class Failure',  value: dataset.class_failure.toLocaleString(), cls: 'bg-red-50'    },
                    ].map(c => (
                      <div key={c.label} className={`${c.cls} rounded-lg p-3 border border-gray-100 text-center`}>
                        <p className="text-xs text-gray-500 font-medium">{c.label}</p>
                        <p className="text-xl font-bold text-gray-900 mt-1">{c.value}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Model info */}
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 mb-6 flex flex-wrap gap-6">
                <div>
                  <p className="text-xs text-gray-500 font-medium">Active Model</p>
                  <p className="text-lg font-bold text-gray-900 mt-0.5">{model.name}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 font-medium">Dataset Size</p>
                  <p className="text-lg font-bold text-gray-900 mt-0.5">{model.dataset_size.toLocaleString()} samples</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 font-medium">Last Trained</p>
                  <p className="text-lg font-bold text-gray-900 mt-0.5">{new Date(model.last_trained).toLocaleString()}</p>
                </div>
              </div>

              {/* KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mb-6">
                {KPI_CARDS.map(({ key, label, color, text }) => (
                  <div key={key} className={`rounded-xl border ${color} shadow-sm p-5`}>
                    <p className="text-xs font-semibold text-gray-500">{label}</p>
                    <p className={`text-3xl font-bold mt-1 ${text}`}>{(scores[key] * 100).toFixed(1)}%</p>
                  </div>
                ))}
              </div>

              {/* Charts row 1 */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
                  <h2 className="text-base font-bold text-gray-800 mb-4">Confusion Matrix</h2>
                  <ConfusionMatrix matrix={confusion_matrix} />
                </div>
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
                  <h2 className="text-base font-bold text-gray-800 mb-1">ROC Curve</h2>
                  <p className="text-xs text-gray-400 mb-3">AUC = {scores.roc_auc.toFixed(4)}</p>
                  <LineChart points={roc_curve} xKey="fpr" yKey="tpr" color="#6366f1" label="False Positive Rate →" />
                </div>
              </div>

              {/* Charts row 2 */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
                  <h2 className="text-base font-bold text-gray-800 mb-1">Precision-Recall Curve</h2>
                  <p className="text-xs text-gray-400 mb-3">F1 = {scores.f1_score.toFixed(4)}</p>
                  <LineChart points={pr_curve} xKey="recall" yKey="precision" color="#10b981" label="Recall →" />
                </div>
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
                  <h2 className="text-base font-bold text-gray-800 mb-4">Feature Importance</h2>
                  <FeatureChart data={feature_importance} />
                </div>
              </div>

              {/* Anomaly Detection + Proactive Prediction */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
                {anomaly_detection && (
                  <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
                    <h2 className="text-base font-bold text-gray-800 mb-4">🔍 Anomaly Detection (Isolation Forest)</h2>
                    <div className="grid grid-cols-2 gap-3">
                      {[
                        { label: 'Precision',           value: `${(anomaly_detection.precision * 100).toFixed(1)}%` },
                        { label: 'Recall',              value: `${(anomaly_detection.recall * 100).toFixed(1)}%`    },
                        { label: 'F1 Score',            value: `${(anomaly_detection.f1_score * 100).toFixed(1)}%`  },
                        { label: 'False Positive Rate', value: `${(anomaly_detection.false_positive_rate * 100).toFixed(1)}%` },
                      ].map(c => (
                        <div key={c.label} className="bg-orange-50 rounded-lg p-3 border border-orange-100 text-center">
                          <p className="text-xs text-gray-500 font-medium">{c.label}</p>
                          <p className="text-xl font-bold text-gray-900 mt-1">{c.value}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {proactive_prediction && (
                  <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
                    <h2 className="text-base font-bold text-gray-800 mb-4">⚡ Proactive Prediction</h2>
                    <div className="grid grid-cols-3 gap-3">
                      {[
                        { label: 'Avg Early Warning', value: `${proactive_prediction.mean_early_warning_lead_time_cycles} cycles` },
                        { label: 'False Positives',   value: proactive_prediction.false_positives.toLocaleString() },
                        { label: 'False Negatives',   value: proactive_prediction.false_negatives.toLocaleString() },
                      ].map(c => (
                        <div key={c.label} className="bg-teal-50 rounded-lg p-3 border border-teal-100 text-center">
                          <p className="text-xs text-gray-500 font-medium">{c.label}</p>
                          <p className="text-xl font-bold text-gray-900 mt-1">{c.value}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Predictions Summary */}
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
                <h2 className="text-base font-bold text-gray-800 mb-4">Predictions Summary</h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {[
                    { label: 'Total Predictions',  value: predictions_summary.total.toLocaleString(),    cls: 'bg-gray-50'   },
                    { label: 'Success Predicted',  value: predictions_summary.success.toLocaleString(),  cls: 'bg-green-50'  },
                    { label: 'Failures Predicted', value: predictions_summary.failures.toLocaleString(), cls: 'bg-red-50'    },
                    { label: 'Failure Rate',        value: `${failureRate}%`,                             cls: 'bg-orange-50' },
                  ].map(card => (
                    <div key={card.label} className={`${card.cls} rounded-lg p-4 border border-gray-100`}>
                      <p className="text-xs text-gray-500 font-medium">{card.label}</p>
                      <p className="text-2xl font-bold text-gray-900 mt-1">{card.value}</p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          );
        })()}
      </div>
    </Layout>
  );
}
