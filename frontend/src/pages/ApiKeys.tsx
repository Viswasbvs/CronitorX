import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import Layout from '../components/Layout';
import useAxiosWithAuth from '../hooks/useAxiosWithAuth';
import moment from 'moment';

interface ApiKey {
  _id: string;
  key: string;
  label: string;
  isActive: boolean;
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
  userId: { name: string; email: string } | null;
}

export default function ApiKeys() {
  const axios = useAxiosWithAuth();
  const [keys, setKeys]           = useState<ApiKey[]>([]);
  const [loading, setLoading]     = useState(true);
  const [creating, setCreating]   = useState(false);
  const [label, setLabel]         = useState('');
  const [newKey, setNewKey]       = useState<string | null>(null);
  const [showForm, setShowForm]   = useState(false);
  const hasKey = keys.length > 0;

  const fetchKeys = async () => {
    try {
      const res = await axios.get('/apikeys');
      setKeys(res.data.data || []);
    } catch {
      toast.error('Failed to fetch API keys');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchKeys(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await axios.post('/apikeys', { label });
      setNewKey(res.data.data?.key);
      setLabel('');
      setShowForm(false);
      fetchKeys();
      toast.success('API key created');
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to create API key');
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (id: string) => {
    if (!confirm('Revoke this API key? It will stop working immediately.')) return;
    try {
      await axios.patch(`/apikeys/${id}/revoke`);
      toast.success('API key revoked');
      fetchKeys();
    } catch {
      toast.error('Failed to revoke');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Permanently delete this API key?')) return;
    try {
      await axios.delete(`/apikeys/${id}`);
      toast.success('API key deleted');
      fetchKeys();
    } catch {
      toast.error('Failed to delete');
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success('Copied to clipboard');
  };

  return (
    <Layout>
      <div className="p-6">
        {/* header */}
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-800">API Keys</h1>
            <p className="text-sm text-gray-500 mt-1">Manage API keys for your organisation</p>
          </div>
          {!hasKey && (
            <button
              onClick={() => setShowForm(f => !f)}
              className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-lg font-semibold"
            >
              + New API Key
            </button>
          )}
        </div>

        {/* create form */}
        {showForm && (
          <form onSubmit={handleCreate} className="bg-white border border-gray-200 rounded-xl p-5 mb-6 flex gap-3 items-end shadow-sm">
            <div className="flex-1">
              <label className="block text-sm font-semibold text-gray-700 mb-1">Label</label>
              <input
                type="text"
                value={label}
                onChange={e => setLabel(e.target.value)}
                placeholder="e.g. Production CLI"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                required
              />
            </div>
            <button
              type="submit"
              disabled={creating}
              className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg font-semibold disabled:opacity-50"
            >
              {creating ? 'Creating...' : 'Create'}
            </button>
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 rounded-lg border text-gray-600 hover:bg-gray-100">
              Cancel
            </button>
          </form>
        )}

        {/* new key reveal — shown once */}
        {newKey && (
          <div className="bg-green-50 border border-green-300 rounded-xl p-5 mb-6">
            <p className="text-sm font-semibold text-green-800 mb-2">⚠️ Copy your API key now — it will not be shown again.</p>
            <div className="flex items-center gap-3">
              <code className="flex-1 bg-white border border-green-200 rounded-lg px-4 py-2 text-sm font-mono text-gray-800 break-all">
                {newKey}
              </code>
              <button
                onClick={() => copyToClipboard(newKey)}
                className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-sm font-semibold"
              >
                Copy
              </button>
              <button onClick={() => setNewKey(null)} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
          </div>
        )}

        {/* keys table */}
        {loading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin rounded-full h-10 w-10 border-t-4 border-blue-500" />
          </div>
        ) : keys.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-200 p-12 text-center text-gray-500">
            No API keys yet. Create one to get started.
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 uppercase text-xs border-b">
                <tr>
                  {['Label', 'Key', 'Status', 'Created By', 'Created', 'Last Used', 'Expires', 'Actions'].map(h => (
                    <th key={h} className="px-5 py-3 text-left">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {keys.map(k => (
                  <tr key={k._id} className="hover:bg-gray-50 transition">
                    <td className="px-5 py-4 font-medium text-gray-800">{k.label}</td>
                    <td className="px-5 py-4 font-mono text-xs text-gray-500">{k.key}</td>
                    <td className="px-5 py-4">
                      <span className={`px-2 py-1 rounded-full text-xs font-semibold ${k.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
                        {k.isActive ? 'Active' : 'Revoked'}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-gray-500 text-xs">{k.userId?.name || '—'}</td>
                    <td className="px-5 py-4 text-gray-500 text-xs">{moment(k.createdAt).format('DD MMM YYYY')}</td>
                    <td className="px-5 py-4 text-gray-500 text-xs">{k.lastUsedAt ? moment(k.lastUsedAt).fromNow() : '—'}</td>
                    <td className="px-5 py-4 text-gray-500 text-xs">{k.expiresAt ? moment(k.expiresAt).format('DD MMM YYYY') : 'Never'}</td>
                    <td className="px-5 py-4">
                      <div className="flex gap-2">
                        {k.isActive && (
                          <button onClick={() => handleRevoke(k._id)}
                            className="text-xs bg-yellow-100 hover:bg-yellow-200 text-yellow-700 px-3 py-1 rounded-lg font-medium">
                            Revoke
                          </button>
                        )}
                        <button onClick={() => handleDelete(k._id)}
                          className="text-xs bg-red-100 hover:bg-red-200 text-red-600 px-3 py-1 rounded-lg font-medium">
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Layout>
  );
}
