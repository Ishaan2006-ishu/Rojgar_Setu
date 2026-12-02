import { useEffect, useState } from 'react';
import { ArrowLeft, BriefcaseBusiness, MailOpen } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getApiErrorMessage } from '../api/auth.js';
import { useAuth } from '../auth/useAuth.js';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import LoadingState from '../components/common/LoadingState.jsx';
import InvitationCard from '../components/invitations/InvitationCard.jsx';
import { INVITATION_STATUS, invitationsApi } from '../services/invitations.js';

const PAGE_SIZE = 50;

const statusFilters = [
  { value: 'all', label: 'All' },
  { value: INVITATION_STATUS.PENDING, label: 'Pending' },
  { value: INVITATION_STATUS.ACCEPTED, label: 'Accepted' },
  { value: INVITATION_STATUS.REJECTED, label: 'Rejected' },
];

function invitationId(invitation) {
  return invitation?._id ?? invitation?.id;
}

function isValidListResponse(result) {
  return Array.isArray(result?.data)
    && Number.isInteger(result?.meta?.totalPages)
    && result.meta.totalPages >= 0;
}

function getLoadErrorMessage(error) {
  return error instanceof Error && error.message === 'The invitations response was incomplete. Please try again.'
    ? error.message
    : getApiErrorMessage(error);
}

async function fetchAllSentInvitations(token) {
  const firstPage = await invitationsApi.listSent(token, { page: 1, limit: PAGE_SIZE });
  if (!isValidListResponse(firstPage)) {
    throw new Error('The invitations response was incomplete. Please try again.');
  }
  const invitations = [...firstPage.data];
  for (let page = 2; page <= firstPage.meta.totalPages; page += 1) {
    const result = await invitationsApi.listSent(token, { page, limit: PAGE_SIZE });
    if (!isValidListResponse(result)) {
      throw new Error('The invitations response was incomplete. Please try again.');
    }
    invitations.push(...result.data);
  }
  return invitations;
}

function EmployerInvitationsHeader() {
  return (
    <header className="dashboard-header">
      <Link className="brand dashboard-brand" to="/dashboard">
        <span className="brand-mark">
          <BriefcaseBusiness size={20} strokeWidth={2.2} />
        </span>
        <span className="brand-name">Rojgar Setu</span>
      </Link>
      <nav className="job-nav" aria-label="Employer navigation">
        <Link to="/employer/jobs">My posted jobs</Link>
        <Link to="/employer/applications">Applications</Link>
        <Link aria-current="page" to="/employer/invitations">Invitations</Link>
        <Link to="/dashboard">Dashboard</Link>
      </nav>
    </header>
  );
}

export default function EmployerInvitationsPage() {
  const { token, user } = useAuth();
  const hasEmployerAccess = user?.capabilities?.includes('employer') ?? false;
  const [invitations, setInvitations] = useState([]);
  const [fetchState, setFetchState] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = `${token ?? ''}:${reloadKey}`;

  useEffect(() => {
    if (!hasEmployerAccess) return undefined;

    let active = true;
    fetchAllSentInvitations(token)
      .then((result) => {
        if (!active) return;
        setInvitations(result);
        setFetchState({ key: requestKey, status: 'ready' });
      })
      .catch((requestError) => {
        if (active) {
          setFetchState({
            key: requestKey,
            status: 'error',
            error: getLoadErrorMessage(requestError),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [hasEmployerAccess, requestKey, token]);

  const currentFetchState = fetchState?.key === requestKey ? fetchState : null;
  const loadState = currentFetchState?.status ?? 'loading';
  const visibleInvitations = invitations.filter(
    (invitation) => statusFilter === 'all' || invitation.status === statusFilter,
  );

  if (!hasEmployerAccess) {
    return (
      <main className="dashboard-page">
        <EmployerInvitationsHeader />
        <section className="profile-content job-content">
          <Link className="profile-back-link" to="/dashboard"><ArrowLeft size={15} /> Dashboard</Link>
          <div className="job-state-card mt-6" role="alert">
            <h1 className="m-0 text-xl font-semibold text-[#18372e]">Employer access required</h1>
            <p>You need an employer profile to view sent invitations.</p>
            <Link className="profile-secondary-button" to="/profiles/employer">Set up employer profile</Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="dashboard-page">
      <EmployerInvitationsHeader />
      <section className="profile-content job-content">
        <Link className="profile-back-link" to="/dashboard"><ArrowLeft size={15} /> Dashboard</Link>
        <div className="job-page-title">
          <div>
            <p className="form-eyebrow">Your outreach</p>
            <h1>Sent invitations</h1>
            <p className="dashboard-description">Track invitations sent to workers for your posted jobs.</p>
          </div>
          <Link className="profile-secondary-button" to="/discovery">
            <BriefcaseBusiness size={16} /> Find workers
          </Link>
        </div>

        <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Filter invitations by status">
          {statusFilters.map(({ value, label }) => (
            <button
              key={value}
              aria-pressed={statusFilter === value}
              className={`min-h-10 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#458568] ${
                statusFilter === value
                  ? 'border-[#176345] bg-[#176345] text-white'
                  : 'border-[#dce5df] bg-white text-[#365248] hover:bg-[#f5f8f6]'
              }`}
              type="button"
              onClick={() => setStatusFilter(value)}
            >
              {label}
            </button>
          ))}
        </div>

        {loadState === 'loading' && <LoadingState message="Loading sent invitations..." />}
        {loadState === 'error' && (
          <ErrorState
            message={currentFetchState.error}
            onRetry={() => setReloadKey((key) => key + 1)}
          />
        )}
        {loadState === 'ready' && visibleInvitations.length === 0 && (
          <EmptyState
            icon={MailOpen}
            title={invitations.length === 0 ? 'No invitations sent yet' : `No ${statusFilter} invitations`}
            description={invitations.length === 0
              ? 'Invitations you send to workers will appear here.'
              : 'There are no sent invitations with this status.'}
            action={invitations.length > 0 && statusFilter !== 'all'
              ? (
                <button
                  className="profile-secondary-button"
                  type="button"
                  onClick={() => setStatusFilter('all')}
                >
                  View all invitations
                </button>
              )
              : null}
          />
        )}
        {loadState === 'ready' && visibleInvitations.length > 0 && (
          <div className="grid gap-4">
            {visibleInvitations.map((invitation) => (
              <InvitationCard
                key={invitationId(invitation)}
                invitation={invitation}
                role="employer"
              />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
