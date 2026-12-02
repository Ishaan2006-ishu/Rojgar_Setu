import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BriefcaseBusiness, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getApiErrorMessage } from '../api/auth.js';
import { useAuth } from '../auth/useAuth.js';
import { HiringOfferForm } from '../components/hirings/HiringOfferForm.jsx';
import { InvitationCard } from '../components/invitations/InvitationCard.jsx';
import { invitationsApi } from '../services/invitations.js';
import { getEmployerHirings } from '../services/hirings.js';

const INVITATION_FILTERS = ['All', 'pending', 'accepted', 'rejected'];
const ACTIVE_HIRING_STATUSES = new Set(['Pending', 'Accepted', 'Active']);

function recordId(record) {
  return record?._id ?? record?.id;
}

function referenceId(reference) {
  return typeof reference === 'object' && reference !== null
    ? recordId(reference)
    : reference;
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

function matchesHiring(hiring, invitationId) {
  return ACTIVE_HIRING_STATUSES.has(hiring.status)
    && String(referenceId(hiring.invitationId)) === String(invitationId);
}

function LoadingState() {
  return (
    <div className="profile-skeleton" role="status" aria-label="Loading sent invitations">
      <span /><span /><span />
    </div>
  );
}

function ErrorState({ message, onRetry }) {
  return (
    <div className="profile-load-error" role="alert">
      <p>{message}</p>
      <button className="profile-secondary-button" type="button" onClick={onRetry}>Try again</button>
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
      <nav className="job-nav" aria-label="Employer invitation navigation">
        <Link to="/employer/jobs">My posted jobs</Link>
        <Link to="/dashboard">Dashboard</Link>
      </nav>
    </header>
  );
}

export function EmployerInvitationsPage() {
  const { token, user } = useAuth();
  const hasEmployerCapability = Boolean(user?.capabilities?.includes('employer'));
  const [invitations, setInvitations] = useState([]);
  const [hirings, setHirings] = useState([]);
  const [loadState, setLoadState] = useState('loading');
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedInvitation, setSelectedInvitation] = useState(null);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    if (!hasEmployerCapability) return undefined;
    let active = true;

    async function loadPage() {
      setLoadState('loading');
      setLoadError('');
      try {
        const [sentInvitations, hiringRecords] = await Promise.all([
          fetchAllPages((page) => invitationsApi.listSent(token, { page, limit: 50 })),
          fetchAllPages((page) => getEmployerHirings(token, { page, limit: 50 })),
        ]);
        if (active) {
          setInvitations(sentInvitations);
          setHirings(hiringRecords);
          setLoadState('ready');
        }
      } catch (requestError) {
        if (active) {
          setLoadError(getApiErrorMessage(requestError));
          setLoadState('error');
        }
      }
    }

    loadPage();
    return () => { active = false; };
  }, [hasEmployerCapability, reloadKey, token]);

  const visibleInvitations = useMemo(
    () => invitations.filter((invitation) =>
      statusFilter === 'All' || normalizeStatus(invitation.status) === statusFilter),
    [invitations, statusFilter],
  );

  const invitationWorker = selectedInvitation?.workerProfile;
  const workerForOffer = invitationWorker && {
    ...invitationWorker,
    id: recordId(invitationWorker),
    displayName: invitationWorker.userId?.name
      ?? invitationWorker.displayName
      ?? 'Worker',
  };
  const requirement = selectedInvitation?.requirement;

  function onHiringCreated(hiring) {
    setHirings((current) => [hiring, ...current]);
    setSelectedInvitation(null);
    setFeedback({
      type: 'success',
      message: 'Hiring offer created. ',
      showHiringLink: true,
    });
  }

  return (
    <main className="dashboard-page">
      <PageHeader />
      <section className="profile-content job-content">
        <Link className="profile-back-link" to="/dashboard">
          <ArrowLeft size={15} aria-hidden="true" /> Dashboard
        </Link>

        {!hasEmployerCapability ? (
          <EmptyState
            title="Employer access required"
            description="You need employer capability to view sent invitations."
            action={<Link className="profile-secondary-button" to="/dashboard">Return to dashboard</Link>}
          />
        ) : (
          <>
            <div className="job-page-title">
              <div>
                <p className="form-eyebrow">For employers</p>
                <h1>Sent invitations</h1>
                <p className="dashboard-description">Track worker responses and create offers from accepted invitations.</p>
              </div>
            </div>

            {feedback && (
              <div
                className={`form-alert${feedback.type === 'success' ? ' success' : ''}`}
                role={feedback.type === 'success' ? 'status' : 'alert'}
              >
                {feedback.type === 'success' && <CheckCircle2 size={17} aria-hidden="true" />}
                <span>
                  {feedback.message}
                  {feedback.showHiringLink && (
                    <Link className="ml-1 font-semibold underline" to="/employer/hirings">
                      View hiring agreements
                    </Link>
                  )}
                </span>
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
                <ErrorState message={loadError} onRetry={() => setReloadKey((key) => key + 1)} />
              )}
              {loadState === 'ready' && invitations.length === 0 && (
                <EmptyState
                  title="No invitations sent yet"
                  description="Invitations sent from your job listings will appear here."
                  action={<Link className="profile-secondary-button" to="/employer/jobs">View posted jobs</Link>}
                />
              )}
              {loadState === 'ready' && invitations.length > 0 && visibleInvitations.length === 0 && (
                <EmptyState
                  title="No matching invitations"
                  description="Choose another status filter to see more invitations."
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
                        role="employer"
                        onInitiateHiring={setSelectedInvitation}
                        hasHiring={hirings.some((hiring) => matchesHiring(hiring, id))}
                      />
                    );
                  })}
                </div>
              )}
            </div>

            {selectedInvitation && workerForOffer && (
              <HiringOfferForm
                isOpen
                onClose={() => setSelectedInvitation(null)}
                worker={workerForOffer}
                jobId={referenceId(requirement)}
                invitationId={recordId(selectedInvitation)}
                defaultTitle={requirement?.title || ''}
                onSuccess={onHiringCreated}
              />
            )}
          </>
        )}
      </section>
    </main>
  );
}
