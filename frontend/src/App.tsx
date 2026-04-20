import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import Login from './pages/Login';
import Signup from './pages/Signup';
import Dashboard from './pages/Dashboard';
import UserManagement from './pages/UserManagement';
import MonitorDetails from './pages/MonitorDetails';
import ApiKeys from './pages/ApiKeys';
import AnomalyDashboard from './pages/AnomalyDashboard';
import PredictJob from './pages/PredictJob';
import LogAnalyzer from './pages/LogAnalyzer';
import ModelMetrics from './pages/ModelMetrics';
import ProactiveMonitoring from './pages/ProactiveMonitoring';
import AuditLogs from './internal/pages/AuditLogs';
import Organizations from './internal/pages/Organizations';
import UsagePlans from './internal/pages/UsagePlans';
import Revenue from './internal/pages/Revenue';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* public */}
        <Route path="/login"  element={<Login />} />
        <Route path="/signup" element={<Signup />} />

        {/* client app */}
        <Route path="/dashboard"      element={<Dashboard />} />
        <Route path="/users"          element={<UserManagement />} />
        <Route path="/monitor/:jobId" element={<MonitorDetails />} />
        <Route path="/apikeys"        element={<ApiKeys />} />

        {/* AI module */}
        <Route path="/anomaly" element={<AnomalyDashboard />} />
        <Route path="/predict" element={<PredictJob />} />
        <Route path="/logs"    element={<LogAnalyzer />} />
        <Route path="/model-metrics" element={<ModelMetrics />} />
        <Route path="/proactive" element={<ProactiveMonitoring />} />

        {/* internal team only */}
        <Route path="/internal/audit-logs"    element={<AuditLogs />} />
        <Route path="/internal/organizations" element={<Organizations />} />
        <Route path="/internal/usage-plans"   element={<UsagePlans />} />
        <Route path="/internal/revenue"       element={<Revenue />} />

        <Route path="/" element={<Navigate to="/login" />} />
      </Routes>
      <ToastContainer position="top-right" autoClose={3000} />
    </BrowserRouter>
  );
}

export default App;
