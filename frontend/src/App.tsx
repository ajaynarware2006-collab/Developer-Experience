import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth';
import { AppLayout } from './components/Layout';
import Landing from './pages/Landing';
import { Login, Signup, Verify, AuthCallback } from './pages/Auth';
import Onboarding from './pages/Onboarding';
import Dashboard from './pages/Dashboard';
import Roadmap from './pages/Roadmap';
import Integrations from './pages/Integrations';
import Jobs from './pages/Jobs';
import Notifications from './pages/Notifications';
import Profile from './pages/Profile';

function Home() {
  const { user, ready } = useAuth();
  if (!ready) return null;
  return user ? <Navigate to="/app/dashboard" replace /> : <Landing />;
}

export default function App() {
  return (
    <AuthProvider>
      <div className="app-bg" />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/verify" element={<Verify />} />
        <Route path="/auth/callback" element={<AuthCallback />} />
        <Route path="/onboarding" element={<Onboarding />} />
        <Route path="/app" element={<AppLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="roadmap" element={<Roadmap />} />
          <Route path="integrations" element={<Integrations />} />
          <Route path="jobs" element={<Jobs />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="profile" element={<Profile />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
