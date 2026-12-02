import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BriefcaseBusiness, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getApiErrorMessage } from '../api/auth.js';
import { useAuth } from '../auth/useAuth.js';
import { InvitationCard } from '../components/invitations/InvitationCard.jsx';
import { invitationsApi } from '../services/invitations.js';

const INVITATION_FILTERS = ['All', 'pending', 'accepted', 'rejected', 'cancelled'];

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
    <div className="profile-skeleton" role="status" aria-label="Loading invitations">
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
      <nav className="job-nav" aria-label="Worker invitation navigation">
        <Link to="/jobs">Browse jobs</Link>
        <Link to="/applications">Applications</Link>
        <Link to="/dashboard">Dashboard</Link>
      </nav>
    </header>
  );
}

export function WorkerInvitationsPage() {
  const { token, user } = useAuth();
  const hasWorkerCapability = Boolean(user?.capabilities?.includes('worker'));
  const [invitations, setInvitations] = useState([]);
  const [loadState, setLoadState] = useState('loading');
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [statusFilter, setStatusFilter] = useState('All');
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    if (!hasWorkerCapability) return undefined;
    let active = true;

    async function loadInvitations() {
      setLoadState('loading');
      setLoadError('');
      try {
        const records = await fetchAllPages((page) =>
          invitationsApi.listReceived(token, { page, limit: 50 }),
        );
        if (active) {
          setInvitations(records);
          setLoadState('ready');
        }
      } catch (requestError) {
        if (active) {
          setLoadError(getApiErrorMessage(requestError));
          setLoadState('error');
        }
      }
    }

    loadInvitations();
    return () => { active = false; };
  }, [hasWorkerCapability, reloadKey, token]);

  async function respondToInvitation(id, decision) {
    const label = decision === 'accepted' ? 'accept' : 'reject';
    if (!window.confirm(`Are you sure you want to ${label} this invitation?`)) return;
    if (actionLoadingId) return;
    const original = invitations.find((item) => String(recordId(item)) === String(id));
    if (!original) return;

    setFeedback(null);
    setActionLoadingId(id);
    try {
      const updated = await invitationsApi.respond(token, id, decision);
      setInvitations((current) =>
        current.map((item) => String(recordId(item)) === String(id)
          ? { ...item, ...updated, requirement: item.requirement }
          : item),
      );
      setFeedback({
        type: 'success',
        message: `Invitation ${decision}.`,
      });
    } catch (requestError) {
      setInvitations((current) =>
        current.map((item) => String(recordId(item)) === String(id) ? original : item),
      );
      setFeedback({ type: 'error', message: getApiErrorMessage(requestError) });
    } finally {
      setActionLoadingId(null);
    }
  }

  const visibleInvitations = useMemo(
    () => invitations.filter((invitation) =>
      statusFilter === 'All' || normalizeStatus(invitation.status) === statusFilter),
    [invitations, statusFilter],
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
            description="You need worker capability to view your invitations."
            action={<Link className="profile-secondary-button" to="/dashboard">Return to dashboard</Link>}
          />
        ) : (
          <>
            <div className="job-page-title">
              <div>
                <p className="form-eyebrow">For workers</p>
                <h1>My invitations</h1>
                <p className="dashboard-description">Review and respond to invitations from employers.</p>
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

            <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Filter invitations by status">
              {INVITATION_FILTERS.map((status) => {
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
              {loadState === 'ready' && invitations.length === 0 && (
                <EmptyState
                  title="No invitations yet"
                  description="Invitations from employers will appear here."
                  action={<Link className="profile-secondary-button" to="/jobs">Browse jobs</Link>}
                />
              )}
              {loadState === 'ready' && invitations.length > 0 && visibleInvitations.length === 0 && (
                <EmptyState
                  title={`No ${statusFilter} invitations`}
                  description="Try another status filter to see more invitations."
                />
              )}
              {loadState === 'ready' && visibleInvitations.length > 0 && (
                <div className="employer-job-list">
                  {visibleInvitations.map((invitation) => {
                    const id = recordId(invitation);
                    return (
                      <InvitationCard
                        key={id}
                        invitation={invitation}
                        role="worker"
                        onRespond={respondToInvitation}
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
