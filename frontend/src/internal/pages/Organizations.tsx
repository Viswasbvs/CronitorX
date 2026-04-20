import { useEffect, useState } from 'react';
import InternalLayout from '../components/InternalLayout';
import { useInternalGuard } from '../useInternalGuard';
import API from '../../api/axios';

export default function Organizations() {
  useInternalGuard();

  const [orgs, setOrgs]       = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    API.get('/internal/organizations')
      .then(r => setOrgs(r.data.data || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <InternalLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Organisations</h1>
        <p className="text-gray-400 text-sm mt-1">{orgs.length} client organisations</p>
      </div>

      {loading ? <div className="text-gray-400">Loading...</div> : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {orgs.map(org => (
            <div key={org._id} className="bg-gray-800 rounded-xl p-5 border border-gray-700 hover:border-indigo-500 transition">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-semibold text-white">{org.name}</h3>
                  <p className="text-xs text-gray-500 mt-0.5">@{org.slug}</p>
                </div>
                <span className="text-xs bg-gray-700 text-gray-300 px-2 py-1 rounded-full">{org.emailDomain}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-4">
                {[
                  { label: 'Users',    value: org.userCount    },
                  { label: 'Monitors', value: org.monitorCount },
                  { label: 'API Keys', value: org.apiKeyCount  },
                ].map(({ label, value }) => (
                  <div key={label} className="bg-gray-900 rounded-lg p-3 text-center">
                    <p className="text-xl font-bold text-white">{value}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{label}</p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-gray-600 mt-3">
                Created {new Date(org.createdAt).toLocaleDateString()}
              </p>
            </div>
          ))}
        </div>
      )}
    </InternalLayout>
  );
}
