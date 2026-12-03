import { useEffect, useState } from 'react';
import { ArrowLeft, BriefcaseBusiness, MailOpen } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getApiErrorMessage } from '../api/auth.js';
import { useAuth } from '../auth/useAuth.js';
import { useLanguage } from '../i18n/useLanguage.js';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import LoadingState from '../components/common/LoadingState.jsx';
import { HiringOfferForm } from '../components/hirings/HiringOfferForm.jsx';
import InvitationCard from '../components/invitations/InvitationCard.jsx';
import { INVITATION_STATUS, invitationsApi } from '../services/invitations.js';
import { getEmployerHirings } from '../services/hirings.js';

const PAGE_SIZE = 50;
const ACTIVE_HIRING_STATUSES = new Set(['Pending', 'Accepted', 'Active']);

const statusFilters = [
  { value: 'all', key: 'common.all' },
  { value: INVITATION_STATUS.PENDING, key: 'status.pending' },
  { value: INVITATION_STATUS.ACCEPTED, key: 'status.accepted' },
  { value: INVITATION_STATUS.REJECTED, key: 'status.rejected' },
];

function invitationId(invitation) {
  return invitation?._id ?? invitation?.id;
}

function referenceId(reference) {
  return reference && typeof reference === 'object'
    ? reference._id ?? reference.id
    : reference;
}

function matchesHiring(hiring, invitationIdValue) {
  return ACTIVE_HIRING_STATUSES.has(hiring.status)
    && String(referenceId(hiring.invitationId)) === String(invitationIdValue);
}

function isValidListResponse(result) {
  return Array.isArray(result?.data)
    && Number.isInteger(result?.meta?.totalPages)
    && result.meta.totalPages >= 0;
}

function getLoadErrorMessage(error) {
  return error instanceof Error && error.message === 'The list response was incomplete. Please try again.'
    ? error.message
    : getApiErrorMessage(error);
}

async function fetchAllPages(fetchPage, token) {
  const firstPage = await fetchPage(token, { page: 1, limit: PAGE_SIZE });
  if (!isValidListResponse(firstPage)) {
    throw new Error('The list response was incomplete. Please try again.');
  }
  const items = [...firstPage.data];
  for (let page = 2; page <= firstPage.meta.totalPages; page += 1) {
    const result = await fetchPage(token, { page, limit: PAGE_SIZE });
    if (!isValidListResponse(result)) {
      throw new Error('The list response was incomplete. Please try again.');
    }
    items.push(...result.data);
  }
  return items;
}

function EmployerInvitationsHeader() {
  const { t } = useLanguage();
  return (
    <header className="dashboard-header">
      <Link className="brand dashboard-brand" to="/dashboard">
        <span className="brand-mark">
          <BriefcaseBusiness size={20} strokeWidth={2.2} />
        </span>
        <span className="brand-name">Rojgar Setu</span>
      </Link>
      <nav className="job-nav" aria-label={t('navigation.employerNavigation', 'Employer navigation')}>
        <Link to="/employer/jobs">{t('navigation.myJobs', 'My posted jobs')}</Link>
        <Link to="/employer/applications">{t('navigation.applications', 'Applications')}</Link>
        <Link aria-current="page" to="/employer/invitations">{t('navigation.invitations', 'Invitations')}</Link>
        <Link to="/dashboard">{t('navigation.dashboard', 'Dashboard')}</Link>
      </nav>
    </header>
  );
}

export function EmployerInvitationsPage() {
  const { t } = useLanguage();
  const { token, user } = useAuth();
  const hasEmployerAccess = user?.capabilities?.includes('employer') ?? false;
  const [invitations, setInvitations] = useState([]);
  const [hirings, setHirings] = useState([]);
  const [fetchState, setFetchState] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedInvitation, setSelectedInvitation] = useState(null);
  const [successMessage, setSuccessMessage] = useState(false);
  const requestKey = `${token ?? ''}:${reloadKey}`;

  useEffect(() => {
    if (!hasEmployerAccess) return undefined;

    let active = true;
    Promise.all([
      fetchAllPages((authToken, params) => invitationsApi.listSent(authToken, params), token),
      fetchAllPages((authToken, params) => getEmployerHirings(authToken, params), token),
    ])
      .then(([result, hiringRecords]) => {
        if (!active) return;
        setInvitations(result);
        setHirings(hiringRecords);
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
  const selectedRequirement = selectedInvitation?.requirement;
  const selectedWorker = selectedInvitation?.workerProfile;
  const workerForOffer = selectedWorker && {
    ...selectedWorker,
    id: referenceId(selectedWorker),
    displayName: selectedWorker.userId?.name
      ?? selectedWorker.name
      ?? selectedWorker.displayName
      ?? 'Worker',
  };

  function onHiringCreated(hiring) {
    setHirings((current) => [hiring, ...current]);
    setSelectedInvitation(null);
    setSuccessMessage(true);
  }

  if (!hasEmployerAccess) {
    return (
      <main className="dashboard-page">
        <EmployerInvitationsHeader />
        <section className="profile-content job-content">
          <Link className="profile-back-link" to="/dashboard"><ArrowLeft size={15} /> {t('navigation.dashboard', 'Dashboard')}</Link>
          <div className="job-state-card mt-6" role="alert">
            <h1 className="m-0 text-xl font-semibold text-[#18372e]">{t('invitations.employerAccessRequired', 'Employer access required')}</h1>
            <p>{t('invitations.employerProfileToView', 'You need an employer profile to view sent invitations.')}</p>
            <Link className="profile-secondary-button" to="/profiles/employer">{t('invitations.setUpEmployer', 'Set up employer profile')}</Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="dashboard-page">
      <EmployerInvitationsHeader />
      <section className="profile-content job-content">
        <Link className="profile-back-link" to="/dashboard"><ArrowLeft size={15} /> {t('navigation.dashboard', 'Dashboard')}</Link>
        <div className="job-page-title">
          <div>
            <p className="form-eyebrow">{t('invitations.yourOutreach', 'Your outreach')}</p>
            <h1>{t('invitations.sentTitle', 'Sent invitations')}</h1>
            <p className="dashboard-description">{t('invitations.sentDescription', 'Track invitations sent to workers for your posted jobs.')}</p>
          </div>
          <Link className="profile-secondary-button" to="/discovery">
            <BriefcaseBusiness size={16} /> Find workers
          </Link>
        </div>

        {successMessage && (
          <div className="mb-5 rounded-xl border border-[#b8dfc7] bg-[#f3fbf5] px-4 py-3 text-sm font-medium text-[#246340]" role="status">
            {t('applications.hiringCreated', 'Hiring offer created.')} <Link className="font-semibold underline" to="/employer/hirings">{t('applications.viewHiringAgreements', 'View hiring agreements')}</Link>
          </div>
        )}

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

        {loadState === 'loading' && <LoadingState message={t('invitations.loadingSent', 'Loading sent invitations...')} />}
        {loadState === 'error' && (
          <ErrorState
            message={currentFetchState.error === 'The list response was incomplete. Please try again.'
              ? t('invitations.incompleteResponse', currentFetchState.error)
              : currentFetchState.error}
            onRetry={() => setReloadKey((key) => key + 1)}
          />
        )}
        {loadState === 'ready' && visibleInvitations.length === 0 && (
          <EmptyState
            icon={MailOpen}
            title={invitations.length === 0
              ? t('invitations.noSent', 'No invitations sent yet')
              : t('invitations.noStatus', 'No {{status}} invitations')
                .replace('{{status}}', t(`status.${statusFilter.toLowerCase()}`, statusFilter))}
            description={invitations.length === 0
              ? t('invitations.sentEmpty', 'Invitations you send to workers will appear here.')
              : t('invitations.noSentStatus', 'There are no sent invitations with this status.')}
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
                role="employer"
                onInitiateHiring={setSelectedInvitation}
                hasHiring={hirings.some((hiring) => matchesHiring(hiring, invitationId(invitation)))}
              />
            ))}
          </div>
        )}
      </section>
      {selectedInvitation && workerForOffer && (
        <HiringOfferForm
          isOpen
          onClose={() => setSelectedInvitation(null)}
          worker={workerForOffer}
          jobId={referenceId(selectedRequirement)}
          invitationId={invitationId(selectedInvitation)}
          defaultTitle={selectedRequirement?.title ?? ''}
          onSuccess={onHiringCreated}
        />
      )}
    </main>
  );
}

export default EmployerInvitationsPage;
