import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BriefcaseBusiness, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getApiErrorMessage } from '../api/auth.js';
import { useAuth } from '../auth/useAuth.js';
import { ApplicationCard } from '../components/applications/ApplicationCard.jsx';
import { applicationsApi } from '../services/applications.js';

const APPLICATION_FILTERS = ['All', 'pending', 'accepted', 'rejected', 'withdrawn'];

function recordId(record) {
  return record?._id ?? record?.id;
}

function normalizeStatus(status) {
  return typeof status === 'string' ? status.trim().toLowerCase() : '';
}

async function fetchAllPages(fetchPage) {
  const firstPage = await fetchPage(1);
  const pageCount = Math.max(1, Number(firstPage.meta?.totalPages) || 1);
  const remaining = await Promise.all(
    Array.from({ length: pageCount - 1 }, (_, index) => fetchPage(index + 2)),
  );
  return [firstPage, ...remaining].flatMap((page) => page.data ?? []);
}

function LoadingState() {
  return (
    <div className="profile-skeleton" role="status" aria-label="Loading applications">
      <span /><span /><span />
    </div>
  );
}

function EmptyState({ title, description, action }) {
  return (
    <section className="job-state-card">
      <h2>{title}</h2>
      <p>{description}</p>
      {action}
    </section>
  );
}

function PageHeader() {
  return (
    <header className="dashboard-header">
      <Link className="brand dashboard-brand" to="/dashboard">
        <span className="brand-mark"><BriefcaseBusiness size={20} strokeWidth={2.2} /></span>
        <span className="brand-name">Rojgar Setu</span>
      </Link>
      <nav className="job-nav" aria-label="Worker application navigation">
        <Link to="/jobs">Browse jobs</Link>
        <Link to="/invitations">Invitations</Link>
        <Link to="/dashboard">Dashboard</Link>
      </nav>
    </header>
  );
}

export function WorkerApplicationsPage() {
  const { token, user } = useAuth();
  const hasWorkerCapability = Boolean(user?.capabilities?.includes('worker'));
  const [applications, setApplications] = useState([]);
  const [loadState, setLoadState] = useState('loading');
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [statusFilter, setStatusFilter] = useState('All');
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    if (!hasWorkerCapability) return undefined;
    let active = true;

    async function loadApplications() {
      setLoadState('loading');
      setLoadError('');
      try {
        const records = await fetchAllPages((page) =>
          applicationsApi.listMine(token, { page, limit: 50 }),
        );
        if (active) {
          setApplications(records);
          setLoadState('ready');
        }
      } catch (requestError) {
        if (active) {
          setLoadError(getApiErrorMessage(requestError));
          setLoadState('error');
        }
      }
    }

    loadApplications();
    return () => { active = false; };
  }, [hasWorkerCapability, reloadKey, token]);

  async function withdrawApplication(id) {
    if (!window.confirm('Withdraw this job application?')) return;
    if (actionLoadingId) return;
    const original = applications.find((item) => String(recordId(item)) === String(id));
    if (!original) return;

    setFeedback(null);
    setActionLoadingId(id);
    try {
      const updated = await applicationsApi.withdraw(token, id);
      setApplications((current) =>
        current.map((item) => String(recordId(item)) === String(id)
          ? { ...item, ...updated, requirement: item.requirement }
          : item),
      );
      setFeedback({ type: 'success', message: 'Your application was withdrawn.' });
    } catch (requestError) {
      setApplications((current) =>
        current.map((item) => String(recordId(item)) === String(id) ? original : item),
      );
      setFeedback({ type: 'error', message: getApiErrorMessage(requestError) });
    } finally {
      setActionLoadingId(null);
    }
  }

  const visibleApplications = useMemo(
    () => applications.filter((application) =>
      statusFilter === 'All' || normalizeStatus(application.status) === statusFilter),
    [applications, statusFilter],
  );

  return (
    <main className="dashboard-page">
      <PageHeader />
      <section className="profile-content job-content">
        <Link className="profile-back-link" to="/dashboard">
          <ArrowLeft size={15} aria-hidden="true" /> Dashboard
        </Link>

        {!hasWorkerCapability ? (
          <EmptyState
            title="Worker access required"
            description="You need worker capability to view your applications."
            action={<Link className="profile-secondary-button" to="/dashboard">Return to dashboard</Link>}
          />
        ) : (
          <>
            <div className="job-page-title">
              <div>
                <p className="form-eyebrow">For workers</p>
                <h1>My applications</h1>
                <p className="dashboard-description">Track applications you have submitted to employers.</p>
              </div>
            </div>

            {feedback && (
              <div
                className={`form-alert${feedback.type === 'success' ? ' success' : ''}`}
                role={feedback.type === 'success' ? 'status' : 'alert'}
              >
                {feedback.type === 'success' && <CheckCircle2 size={17} aria-hidden="true" />}
                <span>{feedback.message}</span>
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Filter applications by status">
              {APPLICATION_FILTERS.map((status) => {
                const selected = statusFilter === status;
                return (
                  <button
                    key={status}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    className={`rounded-full border px-3 py-2 text-sm font-semibold capitalize transition-colors ${
                      selected
                        ? 'border-[#176345] bg-[#eaf6ed] text-[#176345]'
                        : 'border-[#dce5df] bg-white text-[#53675d] hover:bg-[#f5f8f6]'
                    }`}
                    onClick={() => setStatusFilter(status)}
                  >
                    {status}
                  </button>
                );
              })}
            </div>

            <div className="mt-5">
              {loadState === 'loading' && <LoadingState />}
              {loadState === 'error' && (
                <div className="profile-load-error" role="alert">
                  <p>{loadError}</p>
                  <button
                    className="profile-secondary-button"
                    type="button"
                    onClick={() => setReloadKey((key) => key + 1)}
                  >
                    Try again
                  </button>
                </div>
              )}
              {loadState === 'ready' && applications.length === 0 && (
                <EmptyState
                  title="No applications yet"
                  description="Explore open jobs and submit an application to get started."
                  action={<Link className="profile-secondary-button" to="/jobs">Browse jobs</Link>}
                />
              )}
              {loadState === 'ready' && applications.length > 0 && visibleApplications.length === 0 && (
                <EmptyState
                  title={`No ${statusFilter} applications`}
                  description="Try another status filter to see more applications."
                />
              )}
              {loadState === 'ready' && visibleApplications.length > 0 && (
                <div className="employer-job-list">
                  {visibleApplications.map((application) => {
                    const id = recordId(application);
                    return (
                      <ApplicationCard
                        key={id}
                        application={application}
                        role="worker"
                        onWithdraw={withdrawApplication}
                        isActionLoading={String(actionLoadingId) === String(id)}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </main>
  );
}
