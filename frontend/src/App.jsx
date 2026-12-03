import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext.jsx';
import { CapabilityRoute, ProtectedRoute, PublicRoute } from './auth/RouteGuards.jsx';
import { useLanguage } from './i18n/useLanguage.js';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { LoginPage, RegisterPage } from './pages/AuthPages.jsx';
import { ProfilePage } from './pages/ProfilePage.jsx';
import EmployerApplicationsPage from './pages/EmployerApplicationsPage.jsx';
import { EmployerHiringsPage } from './pages/EmployerHiringsPage.jsx';
import EmployerInvitationsPage from './pages/EmployerInvitationsPage.jsx';
import WorkerApplicationsPage from './pages/WorkerApplicationsPage.jsx';
import WorkerDetail from './pages/WorkerDetail.jsx';
import WorkerDiscovery from './pages/WorkerDiscovery.jsx';
import { WorkerHiringsPage } from './pages/WorkerHiringsPage.jsx';
import WorkerInvitationsPage from './pages/WorkerInvitationsPage.jsx';
import PrivateChatsPage from './pages/PrivateChatsPage.jsx';
import JobDiscoveryPage from './pages/JobDiscoveryPage.jsx';
import {
  EmployerMatchedWorkersPage,
  WorkerRecommendedJobsPage,
} from './pages/MatchingPages.jsx';
import {
  EmployerJobsPage,
  JobDetailsPage,
  JobListingPage,
  JobPostingPage,
} from './pages/JobPages.jsx';
import './App.css';

const ChatPage = lazy(() => import('./pages/ChatPage.jsx'));

function App() {
  const { t } = useLanguage();
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<PublicRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Route>
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/chats" element={<PrivateChatsPage />} />
            <Route path="/chats/:conversationId" element={<PrivateChatsPage />} />
            <Route
              path="/chat"
              element={(
                <Suspense fallback={<main className="auth-loading" role="status">{t('chat.loadingConversations', 'Loading conversations…')}</main>}>
                  <ChatPage />
                </Suspense>
              )}
            />
            <Route path="/jobs" element={<JobListingPage />} />
            <Route path="/jobs/:id" element={<JobDetailsPage />} />
            <Route path="/profiles/worker" element={<ProfilePage kind="worker" />} />
            <Route path="/profiles/employer" element={<ProfilePage kind="employer" />} />
            <Route element={<CapabilityRoute capability="employer" />}>
              <Route path="/discovery" element={<WorkerDiscovery />} />
              <Route path="/discovery/:id" element={<WorkerDetail />} />
              <Route path="/jobs/new" element={<JobPostingPage />} />
              <Route path="/employer/jobs" element={<EmployerJobsPage />} />
              <Route path="/employer/jobs/:jobId/matches" element={<EmployerMatchedWorkersPage />} />
              <Route path="/employer/applications" element={<EmployerApplicationsPage />} />
              <Route path="/employer/invitations" element={<EmployerInvitationsPage />} />
              <Route path="/employer/hirings" element={<EmployerHiringsPage />} />
            </Route>
            <Route element={<CapabilityRoute capability="worker" />}>
              <Route path="/applications" element={<WorkerApplicationsPage />} />
              <Route path="/invitations" element={<WorkerInvitationsPage />} />
              <Route path="/jobs/discover" element={<JobDiscoveryPage />} />
              <Route path="/jobs/recommended" element={<WorkerRecommendedJobsPage />} />
              <Route path="/hirings" element={<WorkerHiringsPage />} />
              <Route path="/worker/hirings" element={<WorkerHiringsPage />} />
            </Route>
          </Route>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
