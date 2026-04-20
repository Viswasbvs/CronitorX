import { Link, useNavigate, useLocation } from 'react-router-dom';
import { toast } from 'react-toastify';

const NAV = [
  {
    to: '/dashboard',
    label: 'Dashboard',
    icon: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />,
  },
  {
    to: '/apikeys',
    label: 'API Keys',
    icon: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />,
  },
];

const AI_NAV = [
  {
    to: '/proactive',
    label: 'Proactive Monitoring',
    icon: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />,
  },
  {
    to: '/anomaly',
    label: 'Anomaly Detection',
    icon: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />,
  },
  {
    to: '/predict',
    label: 'Failure Prediction',
    icon: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />,
  },
  {
    to: '/logs',
    label: 'Log Analyzer',
    icon: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />,
  },
  {
    to: '/model-metrics',
    label: 'Model Metrics',
    icon: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />,
  },
];

export default function Sidebar() {
  const navigate  = useNavigate();
  const location  = useLocation();
  const user      = JSON.parse(localStorage.getItem('user') || '{}');

  const handleLogout = () => {
    localStorage.clear();
    toast.success('Logged out');
    navigate('/login');
  };

  const linkCls = (path: string) =>
    `flex items-center gap-3 px-4 py-3 rounded-lg mb-1 transition ${
      location.pathname === path ? 'bg-blue-600 text-white' : 'text-gray-300 hover:bg-gray-800'
    }`;

  return (
    <div className="w-64 bg-gray-900 text-white flex flex-col h-screen">
      <div className="p-6 border-b border-gray-700">
        <h2 className="text-2xl font-bold">Cronitor</h2>
        <p className="text-sm text-gray-400 mt-1">{user.name}</p>
        <p className="text-xs text-gray-500">{user.email}</p>
      </div>

      <nav className="flex-1 p-4 overflow-y-auto">

        {/* Main nav */}
        {NAV.map(({ to, label, icon }) => (
          <Link key={to} to={to} className={linkCls(to)}>
            <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">{icon}</svg>
            {label}
          </Link>
        ))}

        {user.role === 'admin' && (
          <Link to="/users" className={linkCls('/users')}>
            <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
            User Management
          </Link>
        )}

        {/* AI section */}
        <div className="mt-4 mb-2 px-4">
          <p className="text-xs font-bold text-gray-500 uppercase tracking-widest">AI Module</p>
        </div>
        {AI_NAV.map(({ to, label, icon }) => (
          <Link key={to} to={to} className={`flex items-center gap-3 px-4 py-3 rounded-lg mb-1 transition ${
            location.pathname === to ? 'bg-indigo-600 text-white' : 'text-gray-300 hover:bg-gray-800'
          }`}>
            <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">{icon}</svg>
            {label}
          </Link>
        ))}

        {/* Internal */}
        {user.orgType === 'internal' && (
          <>
            <div className="mt-4 mb-2 px-4">
              <p className="text-xs font-bold text-gray-500 uppercase tracking-widest">Internal</p>
            </div>
            <Link to="/internal/audit-logs" className={`flex items-center gap-3 px-4 py-3 rounded-lg mb-1 transition ${
              location.pathname.startsWith('/internal') ? 'bg-purple-600 text-white' : 'text-gray-300 hover:bg-gray-800'
            }`}>
              <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              Internal Panel
            </Link>
          </>
        )}
      </nav>

      <div className="p-4 border-t border-gray-700">
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-gray-300 hover:bg-red-600 hover:text-white transition"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
          </svg>
          Logout
        </button>
      </div>
    </div>
  );
}
