import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';

const links = [
  { to: '/internal/audit-logs',    label: 'Audit Logs',    icon: '🗂️' },
  { to: '/internal/organizations', label: 'Organizations', icon: '🏢' },
  { to: '/internal/usage-plans',   label: 'Usage Plans',   icon: '📊' },
  { to: '/internal/revenue',       label: 'Revenue',       icon: '💰' },
  { to: '/model-metrics',          label: 'Model Metrics', icon: '📈' },
];

export default function InternalSidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem('user') || '{}');

  const handleLogout = () => {
    localStorage.clear();
    toast.success('Logged out');
    navigate('/login');
  };

  return (
    <div className="w-64 bg-gray-950 text-white flex flex-col h-screen border-r border-gray-800">
      <div className="p-6 border-b border-gray-800">
        <div className="flex items-center gap-2">
          <span className="text-xl font-bold text-white">CronitorX</span>
          <span className="text-xs bg-indigo-600 text-white px-2 py-0.5 rounded-full">Internal</span>
        </div>
        <p className="text-sm text-gray-400 mt-2">{user.name}</p>
        <p className="text-xs text-gray-500">{user.email}</p>
      </div>

      <nav className="flex-1 p-4 space-y-1">
        {links.map(({ to, label, icon }) => (
          <Link
            key={to}
            to={to}
            className={`flex items-center gap-3 px-4 py-3 rounded-lg transition text-sm font-medium ${
              location.pathname === to
                ? 'bg-indigo-600 text-white'
                : 'text-gray-400 hover:bg-gray-800 hover:text-white'
            }`}
          >
            <span>{icon}</span>
            {label}
          </Link>
        ))}
      </nav>

      <div className="p-4 border-t border-gray-800">
        <Link to="/dashboard" className="flex items-center gap-3 px-4 py-2 text-sm text-gray-400 hover:text-white transition mb-2">
          ← Back to App
        </Link>
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-gray-400 hover:bg-red-600 hover:text-white transition text-sm"
        >
          🚪 Logout
        </button>
      </div>
    </div>
  );
}
