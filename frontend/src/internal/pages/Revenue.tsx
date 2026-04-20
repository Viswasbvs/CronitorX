import { useEffect, useState } from 'react';
import InternalLayout from '../components/InternalLayout';
import { useInternalGuard } from '../useInternalGuard';
import API from '../../api/axios';

const tierColor = (tier: string) =>
  tier === 'Enterprise' ? 'text-purple-400'
  : tier === 'Pro'      ? 'text-blue-400'
  : 'text-gray-500';

export default function Revenue() {
  useInternalGuard();

  const [data, setData]       = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    API.get('/internal/revenue')
      .then(r => setData(r.data.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <InternalLayout><div className="text-gray-400">Loading...</div></InternalLayout>;

  const stats = [
    { label: 'Monthly Recurring Revenue', value: `$${data.totalMRR.toLocaleString()}`, sub: 'MRR' },
    { label: 'Annual Recurring Revenue',  value: `$${data.totalARR.toLocaleString()}`, sub: 'ARR' },
    { label: 'Total Organisations',       value: data.totalOrgs,  sub: 'all orgs'  },
    { label: 'Paid Organisations',        value: data.paidOrgs,   sub: 'paying'    },
    { label: 'Free Organisations',        value: data.freeOrgs,   sub: 'free tier' },
  ];

  return (
    <InternalLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Revenue</h1>
        <p className="text-gray-400 text-sm mt-1">MRR / ARR overview and per-organisation breakdown</p>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 xl:grid-cols-5 gap-4 mb-8">
        {stats.map(({ label, value, sub }) => (
          <div key={label} className="bg-gray-800 rounded-xl p-5 border border-gray-700">
            <p className="text-xs text-gray-500 uppercase tracking-wide">{sub}</p>
            <p className="text-3xl font-bold text-white mt-1">{value}</p>
            <p className="text-xs text-gray-400 mt-1">{label}</p>
          </div>
        ))}
      </div>

      {/* Per-org breakdown */}
      <div className="bg-gray-800 rounded-xl border border-gray-700 overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-700">
          <h2 className="font-semibold text-white">Per-Organisation Breakdown</h2>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-gray-900 text-gray-400 uppercase text-xs">
            <tr>
              {['Organisation', 'Plan', 'MRR', 'ARR'].map(h => (
                <th key={h} className="px-5 py-3 text-left">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-700">
            {data.breakdown.map((row: any) => (
              <tr key={row.orgId} className="hover:bg-gray-750 transition">
                <td className="px-5 py-3 text-white font-medium">{row.orgName}</td>
                <td className={`px-5 py-3 font-semibold ${tierColor(row.tier)}`}>{row.tier}</td>
                <td className="px-5 py-3 text-gray-300">${row.mrr}</td>
                <td className="px-5 py-3 text-gray-300">${row.mrr * 12}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </InternalLayout>
  );
}
