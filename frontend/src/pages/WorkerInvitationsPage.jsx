import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, BriefcaseBusiness, MailOpen } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getApiErrorMessage } from '../api/auth.js';
import { useAuth } from '../auth/useAuth.js';
import { useLanguage } from '../i18n/useLanguage.js';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import LoadingState from '../components/common/LoadingState.jsx';
import InvitationCard from '../components/invitations/InvitationCard.jsx';
import { INVITATION_STATUS, invitationsApi } from '../services/invitations.js';

const PAGE_SIZE = 50;

const statusFilters = [
  { value: 'all', key: 'common.all' },
  { value: INVITATION_STATUS.PENDING, key: 'status.pending' },
  { value: INVITATION_STATUS.ACCEPTED, key: 'status.accepted' },
  { value: INVITATION_STATUS.REJECTED, key: 'status.rejected' },
];

function invitationId(invitation) {
  return invitation?._id ?? invitation?.id;
}

function invitationTitle(invitation) {
  return invitation?.requirement?.title ?? 'invitation';
}

function isValidListResponse(result) {
  return Array.isArray(result?.data)
    && Number.isInteger(result?.meta?.totalPages)
    && result.meta.totalPages >= 0;
}

function WorkerInvitationsHeader() {
  const { t } = useLanguage();
  return (
    <header className="dashboard-header">
      <Link className="brand dashboard-brand" to="/dashboard">
        <span className="brand-mark">
          <BriefcaseBusiness size={20} strokeWidth={2.2} />
        </span>
        <span className="brand-name">Rojgar Setu</span>
      </Link>
      <nav className="job-nav" aria-label={t('navigation.jobNavigation', 'Job navigation')}>
        <Link to="/jobs">{t('navigation.jobs', 'Browse jobs')}</Link>
        <Link to="/applications">{t('applications.myApplications', 'My applications')}</Link>
        <Link aria-current="page" to="/invitations">{t('invitations.myInvitations', 'My invitations')}</Link>
        <Link to="/dashboard">{t('navigation.dashboard', 'Dashboard')}</Link>
      </nav>
    </header>
  );
}

export default function WorkerInvitationsPage() {
  const { t } = useLanguage();
  const { token, user } = useAuth();
  const hasWorkerAccess = user?.capabilities?.includes('worker') ?? false;
  const [invitations, setInvitations] = useState([]);
  const [fetchState, setFetchState] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [reloadKey, setReloadKey] = useState(0);
  const [processingId, setProcessingId] = useState(null);
  const processingRef = useRef(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const requestKey = `${token ?? ''}:${reloadKey}`;

  useEffect(() => {
    if (!hasWorkerAccess) return undefined;

    let active = true;

    async function loadInvitations() {
      try {
        const firstPage = await invitationsApi.listReceived(token, { page: 1, limit: PAGE_SIZE });
        if (!isValidListResponse(firstPage)) {
          if (active) {
            setFetchState({
              key: requestKey,
              status: 'error',
              error: 'The invitations response was incomplete. Please try again.',
            });
          }
          return;
        }

        const allInvitations = [...firstPage.data];
        for (let page = 2; page <= firstPage.meta.totalPages; page += 1) {
          const result = await invitationsApi.listReceived(token, { page, limit: PAGE_SIZE });
          if (!isValidListResponse(result)) {
            if (active) {
              setFetchState({
                key: requestKey,
                status: 'error',
                error: 'The invitations response was incomplete. Please try again.',
              });
            }
            return;
          }
          allInvitations.push(...result.data);
        }

        if (active) {
          setInvitations(allInvitations);
          setFetchState({ key: requestKey, status: 'ready' });
        }
      } catch (requestError) {
        if (active) {
          setFetchState({
            key: requestKey,
            status: 'error',
            error: getApiErrorMessage(requestError),
          });
        }
      }
    }

    loadInvitations();
    return () => {
      active = false;
    };
  }, [hasWorkerAccess, requestKey, token]);

  const currentFetchState = fetchState?.key === requestKey ? fetchState : null;
  const loadState = currentFetchState?.status ?? 'loading';
  const loadError = currentFetchState?.error ?? '';
  const visibleInvitations = invitations.filter(
    (invitation) => statusFilter === 'all' || invitation.status === statusFilter,
  );

  function retryInvitations() {
    processingRef.current = false;
    setProcessingId(null);
    setSuccessMessage('');
    setActionError('');
    setReloadKey((key) => key + 1);
  }

  async function respondToInvitation(invitation, decision) {
    const id = invitationId(invitation);
    if (
      processingRef.current ||
      invitation.status !== INVITATION_STATUS.PENDING ||
      !id
    ) {
      return;
    }

    processingRef.current = true;
    setProcessingId(id);
    setSuccessMessage('');
    setActionError('');
    try {
      const updatedInvitation = decision === INVITATION_STATUS.ACCEPTED
        ? await invitationsApi.accept(token, id)
        : await invitationsApi.reject(token, id);

      setInvitations((current) => current.map((item) => (
        String(invitationId(item)) === String(id)
          ? { ...item, ...updatedInvitation, requirement: item.requirement }
          : item
      )));
      setSuccessMessage(
        decision === INVITATION_STATUS.ACCEPTED
          ? t('invitations.acceptedSuccess', 'Invitation for {{title}} accepted.')
            .replace('{{title}}', invitationTitle(invitation))
          : t('invitations.rejectedSuccess', 'Invitation for {{title}} rejected.')
            .replace('{{title}}', invitationTitle(invitation)),
      );
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError));
    } finally {
      processingRef.current = false;
      setProcessingId(null);
    }
  }

  if (!hasWorkerAccess) {
    return (
      <main className="dashboard-page">
        <WorkerInvitationsHeader />
        <section className="profile-content job-content">
          <Link className="profile-back-link" to="/dashboard"><ArrowLeft size={15} /> {t('navigation.dashboard', 'Dashboard')}</Link>
          <div className="job-state-card mt-6" role="alert">
            <h1 className="m-0 text-xl font-semibold text-[#18372e]">{t('invitations.workerAccessRequired', 'Worker access required')}</h1>
            <p>{t('invitations.workerProfileToView', 'You need a worker profile to view received invitations.')}</p>
            <Link className="profile-secondary-button" to="/profiles/worker">{t('invitations.setUpWorker', 'Set up worker profile')}</Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="dashboard-page">
      <WorkerInvitationsHeader />
      <section className="profile-content job-content">
        <Link className="profile-back-link" to="/dashboard"><ArrowLeft size={15} /> {t('navigation.dashboard', 'Dashboard')}</Link>
        <div className="job-page-title">
          <div>
            <p className="form-eyebrow">{t('invitations.opportunitiesForYou', 'Opportunities for you')}</p>
            <h1>{t('invitations.myInvitations', 'My invitations')}</h1>
            <p className="dashboard-description">{t('invitations.receivedDescription', 'Review invitations from employers and respond to pending offers.')}</p>
          </div>
          <Link className="profile-secondary-button" to="/jobs">
            <BriefcaseBusiness size={16} /> {t('navigation.jobs', 'Browse jobs')}
          </Link>
        </div>

        <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label={t('invitations.filterByStatus', 'Filter invitations by status')}>
          {statusFilters.map(({ value, key }) => (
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
              {t(key)}
            </button>
          ))}
        </div>

        {loadState === 'loading' && <LoadingState message={t('invitations.loadingMine', 'Loading your invitations...')} />}
        {loadState === 'error' && <ErrorState message={
          loadError === 'The invitations response was incomplete. Please try again.'
            ? t('invitations.incompleteResponse', loadError)
            : loadError
        } onRetry={retryInvitations} />}
        {loadState === 'ready' && successMessage && (
          <div className="mb-5 flex items-center gap-3 rounded-xl border border-[#b8dfc7] bg-[#f3fbf5] px-4 py-3 text-sm font-medium text-[#246340]" role="status">
            <span>{successMessage}</span>
            <button
              aria-label={t('invitations.dismissSuccess', 'Dismiss success message')}
              className="ml-auto rounded px-2 py-1 font-semibold text-[#246340] hover:bg-[#e7f5eb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#458568]"
              type="button"
              onClick={() => setSuccessMessage('')}
            >
              {t('common.dismiss', 'Dismiss')}
            </button>
          </div>
        )}
        {loadState === 'ready' && actionError && (
          <div className="mb-5">
            <ErrorState message={actionError} onRetry={retryInvitations} />
          </div>
        )}
        {loadState === 'ready' && visibleInvitations.length === 0 && (
          <EmptyState
            icon={MailOpen}
            title={invitations.length === 0
              ? t('invitations.noReceived', 'No invitations yet')
              : t('invitations.noStatus', 'No {{status}} invitations')
                .replace('{{status}}', t(`status.${statusFilter.toLowerCase()}`, statusFilter))}
            description={invitations.length === 0
              ? t('invitations.receivedEmpty', 'Invitations from employers will appear here.')
              : t('invitations.noReceivedStatus', 'There are no invitations with this status.')}
            action={invitations.length > 0 && statusFilter !== 'all'
              ? (
                <button
                  className="profile-secondary-button"
                  type="button"
                  onClick={() => setStatusFilter('all')}
                >
                  {t('invitations.viewAll', 'View all invitations')}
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
                role="worker"
                isProcessing={processingId !== null}
                onAccept={(item) => respondToInvitation(item, INVITATION_STATUS.ACCEPTED)}
                onReject={(item) => respondToInvitation(item, INVITATION_STATUS.REJECTED)}
              />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
