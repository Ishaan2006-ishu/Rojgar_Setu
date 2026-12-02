import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, BriefcaseBusiness } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { getApiErrorMessage } from '../api/auth.js';
import { useAuth } from '../auth/useAuth.js';
import { useLanguage } from '../i18n/useLanguage.js';
import ApplicationCard from '../components/applications/ApplicationCard.jsx';
import ApplicationDetailsModal from '../components/applications/ApplicationDetailsModal.jsx';
import ConfirmationDialog from '../components/common/ConfirmationDialog.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import LoadingState from '../components/common/LoadingState.jsx';
import { APPLICATION_STATUS, applicationsApi } from '../services/applications.js';
import { jobsApi } from '../services/jobs.js';
import { openApplicationConversation } from '../services/conversations.js';

const PAGE_SIZE = 50;

const statusFilters = [
  { value: 'all', key: 'common.all' },
  { value: APPLICATION_STATUS.PENDING, key: 'status.pending' },
  { value: APPLICATION_STATUS.ACCEPTED, key: 'status.accepted' },
  { value: APPLICATION_STATUS.REJECTED, key: 'status.rejected' },
  { value: APPLICATION_STATUS.WITHDRAWN, key: 'status.withdrawn' },
];

function applicationId(application) {
  return application?._id ?? application?.id;
}

function requirementId(application) {
  const requirement = application?.requirement;
  return typeof requirement === 'string'
    ? requirement
    : requirement?._id ?? requirement?.id;
}

function applicationTitle(application) {
  const requirement = application?.requirement;
  return typeof requirement === 'object' && requirement !== null
    ? requirement.title ?? 'this requirement'
    : 'this requirement';
}

function WorkerApplicationsHeader() {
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
        <Link aria-current="page" to="/applications">{t('applications.myApplications', 'My applications')}</Link>
        <Link to="/dashboard">{t('navigation.dashboard', 'Dashboard')}</Link>
      </nav>
    </header>
  );
}

export default function WorkerApplicationsPage() {
  const { t } = useLanguage();
  const { token, user } = useAuth();
  const navigate = useNavigate();
  const hasWorkerAccess = user?.capabilities?.includes('worker') ?? false;
  const [applications, setApplications] = useState([]);
  const [fetchState, setFetchState] = useState(null);
  const [actionError, setActionError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState(null);
  const [allApplicationsTotal, setAllApplicationsTotal] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedApplicationId, setSelectedApplicationId] = useState(null);
  const [detailsState, setDetailsState] = useState(null);
  const [detailsReloadKey, setDetailsReloadKey] = useState(0);
  const [pendingWithdrawalId, setPendingWithdrawalId] = useState(null);
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const withdrawalInProgressRef = useRef(false);
  const [chatOpeningId, setChatOpeningId] = useState(null);
  const requestKey = `${token ?? ''}:${page}:${statusFilter}:${reloadKey}`;

  useEffect(() => {
    if (!hasWorkerAccess) return undefined;

    let active = true;
    applicationsApi.listMine(token, {
      page,
      limit: PAGE_SIZE,
      ...(statusFilter !== 'all' && { status: statusFilter }),
    })
      .then((result) => {
        if (!active) return;
        if (!Array.isArray(result.data) || !result.meta) {
          setFetchState({
            key: requestKey,
            status: 'error',
            error: 'The applications response was incomplete. Please try again.',
          });
          return;
        }
        setApplications(result.data);
        setMeta(result.meta);
        if (statusFilter === 'all') setAllApplicationsTotal(result.meta.total);
        setFetchState({ key: requestKey, status: 'ready' });
      })
      .catch((requestError) => {
        if (active) {
          setFetchState({
            key: requestKey,
            status: 'error',
            error: getApiErrorMessage(requestError),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [hasWorkerAccess, page, requestKey, statusFilter, token]);

  const selectedApplication = applications.find(
    (application) => String(applicationId(application)) === String(selectedApplicationId),
  );
  const selectedRequirementId = requirementId(selectedApplication);
  const detailsKey = selectedApplicationId && selectedRequirementId
    ? `${token ?? ''}:${selectedApplicationId}:${selectedRequirementId}:${detailsReloadKey}`
    : '';
  const currentDetailsState = detailsState?.key === detailsKey ? detailsState : null;
  const fullRequirement = currentDetailsState?.status === 'ready'
    ? currentDetailsState.requirement
    : null;
  const detailsLoading = Boolean(detailsKey) && !currentDetailsState;
  const detailsError = currentDetailsState?.status === 'error'
    ? currentDetailsState.error
    : '';
  const pendingWithdrawal = applications.find(
    (application) => String(applicationId(application)) === String(pendingWithdrawalId),
  );
  const visibleApplications = applications.filter(
    (application) => statusFilter === 'all' || application.status === statusFilter,
  );
  const currentFetchState = fetchState?.key === requestKey ? fetchState : null;
  const loadState = currentFetchState?.status ?? 'loading';
  const loadError = currentFetchState?.error ?? '';

  useEffect(() => {
    if (!selectedApplicationId || !selectedRequirementId) return undefined;

    let active = true;
    jobsApi.getById(token, selectedRequirementId)
      .then((requirement) => {
        if (active) {
          setDetailsState({ key: detailsKey, status: 'ready', requirement });
        }
      })
      .catch((requestError) => {
        if (active) {
          setDetailsState({
            key: detailsKey,
            status: 'error',
            error: getApiErrorMessage(requestError),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [detailsKey, selectedApplicationId, selectedRequirementId, token]);

  function chooseStatus(status) {
    setStatusFilter(status);
    setPage(1);
  }

  function requestWithdrawal(application) {
    if (
      application.status === APPLICATION_STATUS.PENDING
      && !isWithdrawing
      && !withdrawalInProgressRef.current
    ) {
      setActionError('');
      setPendingWithdrawalId(applicationId(application));
    }
  }

  async function confirmWithdrawal() {
    if (!pendingWithdrawal || isWithdrawing || withdrawalInProgressRef.current) return;

    const id = applicationId(pendingWithdrawal);
    withdrawalInProgressRef.current = true;
    const changedAt = new Date().toISOString();
    const previousApplication = pendingWithdrawal;
    setIsWithdrawing(true);
    setActionError('');
    setApplications((current) => current.map((application) => (
      String(applicationId(application)) === String(id)
        ? { ...application, status: APPLICATION_STATUS.WITHDRAWN, withdrawnAt: changedAt, updatedAt: changedAt }
        : application
    )));

    try {
      const updatedApplication = await applicationsApi.withdraw(token, id);
      setApplications((current) => current.map((application) => (
        String(applicationId(application)) === String(id)
          ? { ...application, ...updatedApplication, requirement: application.requirement }
          : application
      )));
      setPendingWithdrawalId(null);
    } catch (requestError) {
      setApplications((current) => current.map((application) => (
        String(applicationId(application)) === String(id) ? previousApplication : application
      )));
      setPendingWithdrawalId(null);
      setActionError(getApiErrorMessage(requestError));
    } finally {
      withdrawalInProgressRef.current = false;
      setIsWithdrawing(false);
    }
  }

  function retryApplications() {
    setReloadKey((key) => key + 1);
  }

  async function openChat(application) {
    const id = applicationId(application);
    if (!id || chatOpeningId) return;
    setChatOpeningId(id);
    setActionError('');
    try {
      const conversation = await openApplicationConversation(token, id);
      navigate(`/chats/${conversation._id}`);
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError));
    } finally {
      setChatOpeningId(null);
    }
  }

  if (!hasWorkerAccess) {
    return (
      <main className="dashboard-page">
        <WorkerApplicationsHeader />
        <section className="profile-content job-content">
          <Link className="profile-back-link" to="/dashboard"><ArrowLeft size={15} /> {t('navigation.dashboard', 'Dashboard')}</Link>
          <div className="job-state-card mt-6" role="alert">
            <h1 className="m-0 text-xl font-semibold text-[#18372e]">{t('applications.workerAccessRequired', 'Worker access required')}</h1>
            <p>{t('applications.workerProfileToView', 'You need a worker profile to view submitted applications.')}</p>
            <Link className="profile-secondary-button" to="/profiles/worker">{t('applications.setUpWorker', 'Set up worker profile')}</Link>
          </div>
        </section>
      </main>
    );
  }

  const noApplicationsAtAll = allApplicationsTotal === 0;
  const totalPages = meta?.totalPages ?? 1;

  return (
    <main className="dashboard-page">
      <WorkerApplicationsHeader />
      <section className="profile-content job-content">
        <Link className="profile-back-link" to="/dashboard"><ArrowLeft size={15} /> {t('navigation.dashboard', 'Dashboard')}</Link>
        <div className="job-page-title">
          <div>
            <p className="form-eyebrow">{t('applications.yourActivity', 'Your activity')}</p>
            <h1>{t('applications.myApplications', 'My applications')}</h1>
            <p className="dashboard-description">{t('applications.trackSubmitted', 'Track the applications you have submitted for open jobs.')}</p>
          </div>
          <Link className="profile-secondary-button" to="/jobs">
            <BriefcaseBusiness size={16} /> {t('navigation.jobs', 'Browse jobs')}
          </Link>
        </div>

        <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label={t('applications.filterByStatus', 'Filter applications by status')}>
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
              onClick={() => chooseStatus(value)}
            >
              {t(key)}
            </button>
          ))}
        </div>

        {loadState === 'loading' && <LoadingState message={t('applications.loadingMine', 'Loading your applications...')} />}
        {loadState === 'error' && <ErrorState message={
          loadError === 'The applications response was incomplete. Please try again.'
            ? t('applications.incompleteResponse', loadError)
            : loadError
        } onRetry={retryApplications} />}
        {loadState === 'ready' && actionError && (
          <div className="mb-5">
            <ErrorState message={actionError} onRetry={retryApplications} />
          </div>
        )}
        {loadState === 'ready' && visibleApplications.length === 0 && (
          <EmptyState
            title={noApplicationsAtAll
              ? t('applications.noApplications', 'No applications yet')
              : t('applications.noStatusApplications', 'No {{status}} applications')
                .replace('{{status}}', t(`status.${statusFilter.toLowerCase()}`, statusFilter))}
            description={noApplicationsAtAll
              ? t('applications.browseAndApply', 'Browse open jobs and submit an application to get started.')
              : t('applications.noApplicationsForStatusSimple', 'There are no applications with this status.')}
            action={noApplicationsAtAll
              ? <Link className="profile-secondary-button" to="/jobs">{t('applications.browseOpenJobs', 'Browse open jobs')}</Link>
              : (
                <button
                  className="profile-secondary-button"
                  type="button"
                  onClick={() => chooseStatus('all')}
                >
                  {t('applications.viewAll', 'View all applications')}
                </button>
              )}
          />
        )}
        {loadState === 'ready' && visibleApplications.length > 0 && (
          <div className="grid gap-4">
            {visibleApplications.map((application) => (
              <ApplicationCard
                key={applicationId(application)}
                application={application}
                role="worker"
                isLoading={
                  isWithdrawing
                  || String(chatOpeningId) === String(applicationId(application))
                }
                onViewDetails={(item) => setSelectedApplicationId(applicationId(item))}
                onWithdraw={requestWithdrawal}
                onOpenChat={openChat}
              />
            ))}
          </div>
        )}
        {loadState === 'ready' && totalPages > 1 && (
          <div className="mt-6 flex items-center justify-center gap-4 text-sm text-[#53675d]">
            <button
              className="profile-secondary-button"
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
            >
              {t('discovery.previous', 'Previous')}
            </button>
            <span>{t('common.page', 'Page')} {meta.page} {t('common.of', 'of')} {totalPages}</span>
            <button
              className="profile-secondary-button"
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((current) => current + 1)}
            >
              {t('discovery.next', 'Next')}
            </button>
          </div>
        )}
      </section>

      {selectedApplication && (
        <ApplicationDetailsModal
          isOpen
          application={selectedApplication}
          role="worker"
          requirement={fullRequirement}
          detailsLoading={detailsLoading}
          detailsError={detailsError}
          onRetryDetails={() => setDetailsReloadKey((key) => key + 1)}
          isLoading={isWithdrawing}
          onClose={() => setSelectedApplicationId(null)}
          onWithdraw={requestWithdrawal}
        />
      )}

      <ConfirmationDialog
        isOpen={Boolean(pendingWithdrawal)}
        title={t('applications.withdrawTitle', 'Withdraw this application?')}
        message={t('applications.withdrawMessage', 'Withdraw your application for {{title}}?')
          .replace('{{title}}', applicationTitle(pendingWithdrawal))}
        confirmLabel={t('applications.withdraw', 'Withdraw application')}
        cancelLabel={t('applications.keepApplication', 'Keep application')}
        variant="danger"
        isLoading={isWithdrawing}
        onConfirm={confirmWithdrawal}
        onCancel={() => setPendingWithdrawalId(null)}
      />
    </main>
  );
}
