import { useState } from 'react';
import { toast } from 'react-toastify';
import axios from 'axios';
import Layout from '../components/Layout';

const AI_URL = 'http://localhost:8000';

const SEV_STYLE: Record<string, string> = {
  HIGH:   'bg-red-100 text-red-700 border-red-200',
  MEDIUM: 'bg-yellow-100 text-yellow-700 border-yellow-200',
  LOW:    'bg-green-100 text-green-700 border-green-200',
};

const PROB_COLOR = (p: number) =>
  p >= 0.7 ? 'text-red-600' : p >= 0.4 ? 'text-yellow-600' : 'text-green-600';

interface PredictResult {
  job_id: string;
  job_name: string;
  will_fail: boolean;
  failure_probability: number;
  risk_level: string;
  confidence: string;
  risk_factors: string[];
  recommendation: string;
}

const defaultForm = {
  job_id:            '',
  org_id:            '',
  job_name:          '',
  execution_time:    '',
  cpu_usage:         '',
  memory_usage:      '',
  retry_count:       '0',
  previous_failures: '0',
  disk_usage:        '',
  concurrent_jobs:   '',
  queue_size:        '',
  failure_rate_7d:   '',
  consecutive_failures: '',
  last_run_status:   '0',
  input_row_count:   '',
  upstream_job_status: '0',
  upstream_delay:    '',
};

export default function PredictJob() {
  const [form, setForm]       = useState(defaultForm);
  const [result, setResult]   = useState<PredictResult | null>(null);
  const [loading, setLoading] = useState(false);

  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.job_id || !form.job_name || !form.execution_time || !form.cpu_usage || !form.memory_usage) {
      toast.error('Fill in Job ID, Job Name, Execution Time, CPU and Memory');
      return;
    }
    setLoading(true);
    setResult(null);
    try {
      const payload: Record<string, any> = {
        job_id:            form.job_id,
        org_id:            form.org_id || 'default',
        job_name:          form.job_name,
        execution_time:    parseFloat(form.execution_time),
        cpu_usage:         parseFloat(form.cpu_usage),
        memory_usage:      parseFloat(form.memory_usage),
        retry_count:       parseInt(form.retry_count) || 0,
        previous_failures: parseInt(form.previous_failures) || 0,
        last_run_status:   parseInt(form.last_run_status) || 0,
        upstream_job_status: parseInt(form.upstream_job_status) || 0,
      };
      if (form.disk_usage)           payload.disk_usage           = parseFloat(form.disk_usage);
      if (form.concurrent_jobs)      payload.concurrent_jobs      = parseInt(form.concurrent_jobs);
      if (form.queue_size)           payload.queue_size           = parseInt(form.queue_size);
      if (form.failure_rate_7d)      payload.failure_rate_7d      = parseFloat(form.failure_rate_7d);
      if (form.consecutive_failures) payload.consecutive_failures = parseInt(form.consecutive_failures);
      if (form.input_row_count)      payload.input_row_count      = parseInt(form.input_row_count);
      if (form.upstream_delay)       payload.upstream_delay       = parseFloat(form.upstream_delay);

      const res = await axios.post(`${AI_URL}/predict`, payload);
      setResult(res.data);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Prediction failed — is the model trained?');
    } finally {
      setLoading(false);
    }
  };

  const Field = ({ label, k, placeholder, type = 'number' }: { label: string; k: string; placeholder?: string; type?: string }) => (
    <div>
      <label className="text-xs font-semibold text-gray-500 mb-1 block">{label}</label>
      <input
        type={type}
        value={(form as any)[k]}
        onChange={e => set(k, e.target.value)}
        placeholder={placeholder}
        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
      />
    </div>
  );

  const Select = ({ label, k, options }: { label: string; k: string; options: { value: string; label: string }[] }) => (
    <div>
      <label className="text-xs font-semibold text-gray-500 mb-1 block">{label}</label>
      <select
        value={(form as any)[k]}
        onChange={e => set(k, e.target.value)}
        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
      >
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );

  return (
    <Layout>
      <div className="p-6 bg-slate-100 min-h-screen">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Failure Prediction</h1>
          <p className="text-gray-500 text-sm mt-1">SGDClassifier · 14 features · Trained on historical ETL runs</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

          {/* Form */}
          <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-5">

            <div>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">Identity</p>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Job ID *"   k="job_id"   type="text" placeholder="job_001" />
                <Field label="Job Name *" k="job_name" type="text" placeholder="etl_orders" />
                <Field label="Org ID"     k="org_id"   type="text" placeholder="org_abc" />
              </div>
            </div>

            <div>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">Core Metrics *</p>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Execution Time (s)" k="execution_time"    placeholder="120" />
                <Field label="CPU Usage (%)"       k="cpu_usage"         placeholder="45" />
                <Field label="Memory Usage (%)"    k="memory_usage"      placeholder="60" />
                <Field label="Retry Count"         k="retry_count"       placeholder="0" />
                <Field label="Previous Failures"   k="previous_failures" placeholder="0" />
              </div>
            </div>

            <div>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">System</p>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Disk Usage (%)"    k="disk_usage"      placeholder="50" />
                <Field label="Concurrent Jobs"   k="concurrent_jobs" placeholder="1" />
                <Field label="Queue Size"        k="queue_size"      placeholder="0" />
              </div>
            </div>

            <div>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">History</p>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Failure Rate 7d (0–1)" k="failure_rate_7d"      placeholder="0.1" />
                <Field label="Consecutive Failures"  k="consecutive_failures" placeholder="0" />
                <Select label="Last Run Status" k="last_run_status"
                  options={[{ value: '0', label: 'Success' }, { value: '1', label: 'Failure' }]} />
              </div>
            </div>

            <div>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">Data Volume & Dependency</p>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Input Row Count"      k="input_row_count"    placeholder="10000" />
                <Field label="Upstream Delay (s)"   k="upstream_delay"     placeholder="0" />
                <Select label="Upstream Job Status" k="upstream_job_status"
                  options={[{ value: '0', label: 'OK' }, { value: '1', label: 'Failed' }]} />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg disabled:opacity-50 transition"
            >
              {loading ? 'Predicting…' : '🔮 Run Prediction'}
            </button>
          </form>

          {/* Result */}
          <div>
            {result ? (
              <div className="space-y-4">

                {/* Verdict card */}
                <div className={`rounded-xl border p-6 ${result.will_fail ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200'}`}>
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Verdict</p>
                      <p className={`text-3xl font-black mt-1 ${result.will_fail ? 'text-red-600' : 'text-green-600'}`}>
                        {result.will_fail ? '⚠️ Will Fail' : '✅ Looks Healthy'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-gray-500">Failure Probability</p>
                      <p className={`text-4xl font-black ${PROB_COLOR(result.failure_probability)}`}>
                        {(result.failure_probability * 100).toFixed(1)}%
                      </p>
                    </div>
                  </div>

                  {/* Probability bar */}
                  <div className="w-full bg-gray-200 rounded-full h-3 mb-4">
                    <div
                      className={`h-3 rounded-full transition-all ${
                        result.failure_probability >= 0.7 ? 'bg-red-500' :
                        result.failure_probability >= 0.4 ? 'bg-yellow-400' : 'bg-green-500'
                      }`}
                      style={{ width: `${result.failure_probability * 100}%` }}
                    />
                  </div>

                  <div className="flex gap-3">
                    <span className={`text-xs font-bold px-3 py-1 rounded-full border ${SEV_STYLE[result.risk_level] || 'bg-gray-100 text-gray-600'}`}>
                      {result.risk_level} RISK
                    </span>
                    <span className="text-xs font-medium px-3 py-1 rounded-full bg-gray-100 text-gray-600 border border-gray-200">
                      {result.confidence} confidence
                    </span>
                  </div>
                </div>

                {/* Risk factors */}
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
                  <p className="text-sm font-bold text-gray-700 mb-3">Risk Factors</p>
                  <ul className="space-y-2">
                    {result.risk_factors.map((f, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-gray-600">
                        <span className="mt-0.5 text-orange-400 shrink-0">▸</span>
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Recommendation */}
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
                  <p className="text-sm font-bold text-gray-700 mb-2">Recommendation</p>
                  <p className="text-sm text-gray-600">{result.recommendation}</p>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-16 text-center h-full flex flex-col items-center justify-center">
                <p className="text-5xl mb-4">🔮</p>
                <p className="text-gray-600 font-semibold text-lg">Fill in the form and run prediction</p>
                <p className="text-gray-400 text-sm mt-2">Make sure the model is trained first via POST /train</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
