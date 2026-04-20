import { useEffect, useState } from 'react';
import InternalLayout from '../components/InternalLayout';
import { useInternalGuard } from '../useInternalGuard';
import API from '../../api/axios';

const tierColor = (tier: string) =>
  tier === 'Enterprise' ? 'bg-purple-600'
  : tier === 'Pro'      ? 'bg-blue-600'
  : 'bg-gray-600';

const pct = (used: number, max: number) =>
  max === -1 ? 100 : Math.min(Math.round((used / max) * 100), 100);

export default function UsagePlans() {
  useInternalGuard();

  const [plans, setPlans]     = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    API.get('/internal/usage-plans')
      .then(r => setPlans(r.data.data || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <InternalLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Usage Plans</h1>
        <p className="text-gray-400 text-sm mt-1">Per-organisation tier and resource usage</p>
      </div>

      {loading ? <div className="text-gray-400">Loading...</div> : (
        <div className="space-y-4">
          {plans.map(plan => (
            <div key={plan.orgId} className="bg-gray-800 rounded-xl p-5 border border-gray-700">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-semibold text-white">{plan.orgName}</h3>
                  <p className="text-xs text-gray-500">@{plan.slug}</p>
                </div>
                <span className={`text-xs text-white px-3 py-1 rounded-full font-medium ${tierColor(plan.tier)}`}>
                  {plan.tier}
                </span>
              </div>

              <div className="space-y-3">
                {[
                  { label: 'Monitors', used: plan.monitorCount, max: plan.limits.monitors },
                  { label: 'Log Entries', used: plan.logCount,  max: plan.limits.logs    },
                  { label: 'Users',    used: plan.userCount,    max: plan.limits.users   },
                ].map(({ label, used, max }) => (
                  <div key={label}>
                    <div className="flex justify-between text-xs text-gray-400 mb-1">
                      <span>{label}</span>
                      <span>{used} / {max === -1 ? '∞' : max}</span>
                    </div>
                    <div className="h-1.5 bg-gray-700 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${pct(used, max) >= 90 ? 'bg-red-500' : 'bg-indigo-500'}`}
                        style={{ width: `${pct(used, max)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </InternalLayout>
  );
}
