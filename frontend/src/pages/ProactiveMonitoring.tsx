import { useEffect, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import Layout from '../components/Layout';

const AI_URL = 'http://localhost:8000';

interface RiskAssessment {
  risk_level: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
  risk_score: number;
  risk_factors: string[];
  early_warning_cycles: number;
  intervention_required: boolean;
}

interface Recommendation {
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  action: string;
  description: string;
  timeline: string;
}

interface HealthMetrics {
  total_runs: number;
  failure_rate_30d: number;
  failure_rate_7d: number;
  failure_rate_24h: number;
  avg_execution_time: number;
  execution_time_trend: number;
  avg_cpu_usage: number;
  avg_memory_usage: number;
  consecutive_failures: number;
  days_since_last_failure: number;
  resource_pressure_score: number;
  stability_score: number;
}

interface JobAnalysis {
  job_name: string;
  org_id?: string;
  analysis_timestamp?: string;
  health_metrics?: HealthMetrics;
  risk_assessment?: RiskAssessment;
  recommendations?: Recommendation[];
  failure_prediction?: {
    probability: number;
    confidence: string;
    risk_level: string;
  };
  error?: string;
}

interface DashboardData {
  summary: {
    total_jobs: number;
    high_risk_jobs: number;
    medium_risk_jobs: number;
    low_risk_jobs: number;
    critical_alerts: number;
    requires_attention: number;
  };
  job_analyses: JobAnalysis[];
}

function RiskBadge({ level, score }: { level: string; score?: number }) {
  const colors = {
    HIGH: 'bg-red-100 text-red-800 border-red-200',
    MEDIUM: 'bg-yellow-100 text-yellow-800 border-yellow-200',
    LOW: 'bg-green-100 text-green-800 border-green-200',
    UNKNOWN: 'bg-gray-100 text-gray-800 border-gray-200'
  };

  return (
    <span className={`px-2 py-1 rounded-full text-xs font-semibold border ${colors[level as keyof typeof colors] || colors.UNKNOWN}`}>
      {level} {score !== undefined && `(${(score * 100).toFixed(0)}%)`}
    </span>
  );
}

function PriorityBadge({ priority }: { priority: string }) {
  const colors = {
    CRITICAL: 'bg-red-600 text-white',
    HIGH: 'bg-orange-500 text-white',
    MEDIUM: 'bg-yellow-500 text-white',
    LOW: 'bg-blue-500 text-white'
  };

  return (
    <span className={`px-2 py-1 rounded text-xs font-semibold ${colors[priority as keyof typeof colors] || colors.LOW}`}>
      {priority}
    </span>
  );
}

function JobHealthCard({ analysis }: { analysis: JobAnalysis }) {
  const { job_name, health_metrics, risk_assessment, recommendations, failure_prediction } = analysis;
  
  // Handle missing data gracefully
  if (!health_metrics || !risk_assessment || !failure_prediction) {
    return (
      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <div className="flex justify-between items-start mb-3">
          <div>
            <h3 className="font-semibold text-gray-900">{job_name}</h3>
            <p className="text-sm text-gray-500">Insufficient data for analysis</p>
          </div>
          <RiskBadge level="UNKNOWN" />
        </div>
        <p className="text-sm text-gray-400">Initialize the detector to analyze this job</p>
      </div>
    );
  }
  
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4 hover:shadow-md transition-shadow">
      <div className="flex justify-between items-start mb-3">
        <div>
          <h3 className="font-semibold text-gray-900">{job_name}</h3>
          <p className="text-sm text-gray-500">
            {health_metrics.total_runs || 0} runs • {(health_metrics.days_since_last_failure || 0).toFixed(1)} days since failure
          </p>
        </div>
        <RiskBadge level={risk_assessment.risk_level} score={risk_assessment.risk_score} />
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-3 gap-3 mb-3">
        <div className="text-center">
          <p className="text-xs text-gray-500">Failure Rate (24h)</p>
          <p className={`font-semibold ${(health_metrics.failure_rate_24h || 0) > 0.3 ? 'text-red-600' : 'text-green-600'}`}>
            {((health_metrics.failure_rate_24h || 0) * 100).toFixed(1)}%
          </p>
        </div>
        <div className="text-center">
          <p className="text-xs text-gray-500">Stability</p>
          <p className={`font-semibold ${(health_metrics.stability_score || 0) < 0.5 ? 'text-red-600' : 'text-green-600'}`}>
            {((health_metrics.stability_score || 0) * 100).toFixed(0)}%
          </p>
        </div>
        <div className="text-center">
          <p className="text-xs text-gray-500">Next Failure</p>
          <p className={`font-semibold ${(failure_prediction.probability || 0) > 0.7 ? 'text-red-600' : (failure_prediction.probability || 0) > 0.4 ? 'text-yellow-600' : 'text-green-600'}`}>
            {((failure_prediction.probability || 0) * 100).toFixed(0)}%
          </p>
        </div>
      </div>

      {/* Risk Factors */}
      {risk_assessment.risk_factors && risk_assessment.risk_factors.length > 0 && (
        <div className="mb-3">
          <p className="text-xs font-medium text-gray-700 mb-1">Risk Factors:</p>
          <div className="space-y-1">
            {risk_assessment.risk_factors.slice(0, 2).map((factor, idx) => (
              <p key={idx} className="text-xs text-red-600">• {factor}</p>
            ))}
            {risk_assessment.risk_factors.length > 2 && (
              <p className="text-xs text-gray-500">+ {risk_assessment.risk_factors.length - 2} more</p>
            )}
          </div>
        </div>
      )}

      {/* Top Recommendation */}
      {recommendations && recommendations.length > 0 && (
        <div className="border-t pt-2">
          <div className="flex items-center justify-between">
            <div className="flex-1">
              <p className="text-xs font-medium text-gray-700">{recommendations[0].action}</p>
              <p className="text-xs text-gray-500">{recommendations[0].timeline}</p>
            </div>
            <PriorityBadge priority={recommendations[0].priority} />
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProactiveMonitoring() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [initializing, setInitializing] = useState(false);

  const fetchDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await axios.get(`${AI_URL}/proactive/dashboard`);
      setData(response.data);
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to load proactive monitoring data');
    } finally {
      setLoading(false);
    }
  };

  const initializeDetector = async () => {
    setInitializing(true);
    try {
      await axios.post(`${AI_URL}/proactive/initialize`);
      toast.success('Proactive detector initialized successfully');
      fetchDashboard();
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to initialize detector');
    } finally {
      setInitializing(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
    // Auto-refresh every 5 minutes
    const interval = setInterval(fetchDashboard, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <Layout>
      <div className="p-6 bg-slate-100 min-h-screen">
        {/* Header */}
        <div className="flex justify-between items-start mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">🚨 Proactive Monitoring</h1>
            <p className="text-gray-500 text-sm mt-1">Real-time failure prediction and health monitoring</p>
          </div>
          <div className="flex gap-2">
            <button 
              onClick={initializeDetector} 
              disabled={initializing}
              className="px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition"
            >
              {initializing ? '⟳ Initializing...' : '🔧 Initialize Detector'}
            </button>
            <button 
              onClick={fetchDashboard} 
              disabled={loading}
              className="px-4 py-2 text-sm bg-white border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50 transition"
            >
              {loading ? '⟳ Refreshing...' : '⟳ Refresh'}
            </button>
          </div>
        </div>

        {/* Loading State */}
        {loading && !data && (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin h-10 w-10 border-4 border-indigo-500 border-t-transparent rounded-full" />
          </div>
        )}

        {/* Error State */}
        {error && !loading && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-8 text-center mb-6">
            <p className="text-4xl mb-3">⚠️</p>
            <p className="text-red-700 font-semibold">{error}</p>
            <p className="text-red-500 text-sm mt-1">Try initializing the detector first</p>
          </div>
        )}

        {/* Dashboard Content */}
        {data && (
          <>
            {/* Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
              <div className="bg-white rounded-lg border border-gray-200 p-4 text-center">
                <p className="text-2xl font-bold text-gray-900">{data.summary.total_jobs}</p>
                <p className="text-xs text-gray-500">Total Jobs</p>
              </div>
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-center">
                <p className="text-2xl font-bold text-red-600">{data.summary.high_risk_jobs}</p>
                <p className="text-xs text-red-600">High Risk</p>
              </div>
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 text-center">
                <p className="text-2xl font-bold text-yellow-600">{data.summary.medium_risk_jobs}</p>
                <p className="text-xs text-yellow-600">Medium Risk</p>
              </div>
              <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-center">
                <p className="text-2xl font-bold text-green-600">{data.summary.low_risk_jobs}</p>
                <p className="text-xs text-green-600">Low Risk</p>
              </div>
              <div className="bg-orange-50 border border-orange-200 rounded-lg p-4 text-center">
                <p className="text-2xl font-bold text-orange-600">{data.summary.critical_alerts}</p>
                <p className="text-xs text-orange-600">Critical Alerts</p>
              </div>
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-center">
                <p className="text-2xl font-bold text-blue-600">{data.summary.requires_attention}</p>
                <p className="text-xs text-blue-600">Need Attention</p>
              </div>
            </div>

            {/* Job Health Cards */}
            <div className="mb-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Job Health Overview</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {data.job_analyses.map((analysis, idx) => (
                  <JobHealthCard key={`${analysis.job_name}-${idx}`} analysis={analysis} />
                ))}
              </div>
            </div>

            {/* Critical Jobs Section */}
            {data.summary.high_risk_jobs > 0 && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-6">
                <h2 className="text-xl font-bold text-red-800 mb-4">🚨 Critical Jobs Requiring Immediate Attention</h2>
                <div className="space-y-3">
                  {data.job_analyses
                    .filter(job => job.risk_assessment?.risk_level === 'HIGH')
                    .map((job, idx) => (
                      <div key={idx} className="bg-white rounded-lg p-4 border border-red-200">
                        <div className="flex justify-between items-start mb-2">
                          <h3 className="font-semibold text-gray-900">{job.job_name}</h3>
                          <span className="text-xs text-red-600 font-medium">
                            {job.risk_assessment?.early_warning_cycles || 1} cycles warning
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-4 text-sm">
                          <div>
                            <p className="text-gray-600">Failure Probability: <span className="font-semibold text-red-600">{((job.failure_prediction?.probability || 0) * 100).toFixed(0)}%</span></p>
                            <p className="text-gray-600">Risk Factors: <span className="font-semibold">{job.risk_assessment?.risk_factors?.length || 0}</span></p>
                          </div>
                          <div>
                            <p className="text-gray-600">Consecutive Failures: <span className="font-semibold">{job.health_metrics?.consecutive_failures || 0}</span></p>
                            <p className="text-gray-600">Stability: <span className="font-semibold">{((job.health_metrics?.stability_score || 0) * 100).toFixed(0)}%</span></p>
                          </div>
                        </div>
                        {job.recommendations && job.recommendations.length > 0 && (
                          <div className="mt-3 pt-3 border-t border-red-100">
                            <p className="text-sm font-medium text-red-800">Immediate Action Required:</p>
                            <p className="text-sm text-red-700">{job.recommendations[0].description}</p>
                          </div>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Layout>
  );
}