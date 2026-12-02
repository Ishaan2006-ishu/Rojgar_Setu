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
import { HiringOfferForm } from '../components/hirings/HiringOfferForm.jsx';
import { APPLICATION_STATUS, applicationsApi } from '../services/applications.js';
import { jobsApi } from '../services/jobs.js';
import { getEmployerHirings } from '../services/hirings.js';
import { openApplicationConversation } from '../services/conversations.js';

const PAGE_SIZE = 50;
const ACTIVE_HIRING_STATUSES = new Set(['Pending', 'Accepted', 'Active']);

const statusFilters = [
  { value: 'all', key: 'common.all' },
  { value: APPLICATION_STATUS.PENDING, key: 'status.pending' },
  { value: APPLICATION_STATUS.ACCEPTED, key: 'status.accepted' },
  { value: APPLICATION_STATUS.REJECTED, key: 'status.rejected' },
];

function itemId(item) {
  return item?._id ?? item?.id;
}

function referenceId(reference) {
  return reference && typeof reference === 'object' ? itemId(reference) : reference;
}

function matchesHiring(hiring, applicationId) {
  return ACTIVE_HIRING_STATUSES.has(hiring.status)
    && String(referenceId(hiring.applicationId)) === String(applicationId);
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

async function loadAllPages(fetchPage, token) {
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

function EmployerApplicationsHeader() {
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
        <Link aria-current="page" to="/employer/applications">{t('navigation.applications', 'Applications')}</Link>
        <Link to="/employer/invitations">{t('navigation.invitations', 'Invitations')}</Link>
        <Link to="/dashboard">{t('navigation.dashboard', 'Dashboard')}</Link>
      </nav>
    </header>
  );
}

export function EmployerApplicationsPage() {
  const { t } = useLanguage();
  const { token, user } = useAuth();
  const navigate = useNavigate();
  const hasEmployerAccess = user?.capabilities?.includes('employer') ?? false;
  const [jobs, setJobs] = useState([]);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [jobFetchState, setJobFetchState] = useState(null);
  const [applications, setApplications] = useState([]);
  const [hirings, setHirings] = useState([]);
  const [applicationFetchState, setApplicationFetchState] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [jobsReloadKey, setJobsReloadKey] = useState(0);
  const [applicationsReloadKey, setApplicationsReloadKey] = useState(0);
  const [selectedApplicationId, setSelectedApplicationId] = useState(null);
  const [selectedHiringApplication, setSelectedHiringApplication] = useState(null);
  const [reviewAction, setReviewAction] = useState(null);
  const [isReviewing, setIsReviewing] = useState(false);
  const [chatOpeningId, setChatOpeningId] = useState(null);
  const [successMessage, setSuccessMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const reviewInProgressRef = useRef(false);

  const jobsRequestKey = `${token ?? ''}:${jobsReloadKey}`;
  const currentJobFetchState = jobFetchState?.key === jobsRequestKey ? jobFetchState : null;
  const jobsLoadState = currentJobFetchState?.status ?? 'loading';
  const selectedJob = jobs.find((job) => String(itemId(job)) === String(selectedJobId))
    ?? jobs[0]
    ?? null;
  const activeJobId = itemId(selectedJob);
  const applicationsRequestKey = `${token ?? ''}:${activeJobId ?? ''}:${applicationsReloadKey}`;
  const currentApplicationFetchState = applicationFetchState?.key === applicationsRequestKey
    ? applicationFetchState
    : null;
  const applicationsLoadState = currentApplicationFetchState?.status ?? 'loading';
  const selectedApplication = applications.find(
    (application) => String(itemId(application)) === String(selectedApplicationId),
  );
  const pendingReviewApplication = applications.find(
    (application) => String(itemId(application)) === String(reviewAction?.id),
  );
  const visibleApplications = applications.filter(
    (application) => statusFilter === 'all' || application.status === statusFilter,
  );

  useEffect(() => {
    if (!hasEmployerAccess) return undefined;

    let active = true;
    Promise.all([
      loadAllPages((authToken, params) => jobsApi.listMine(authToken, params), token),
      loadAllPages((authToken, params) => getEmployerHirings(authToken, params), token),
    ])
      .then(([result, hiringRecords]) => {
        if (!active) return;
        setJobs(result);
        setHirings(hiringRecords);
        setSelectedJobId((current) => (
          current && result.some((job) => String(itemId(job)) === String(current))
            ? current
            : String(itemId(result[0]) ?? '')
        ));
        setJobFetchState({ key: jobsRequestKey, status: 'ready' });
      })
      .catch((requestError) => {
        if (active) {
          setJobFetchState({
            key: jobsRequestKey,
            status: 'error',
            error: getLoadErrorMessage(requestError),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [hasEmployerAccess, jobsRequestKey, token]);

  useEffect(() => {
    if (!hasEmployerAccess || jobsLoadState !== 'ready' || !activeJobId) return undefined;

    let active = true;
    loadAllPages(
      (authToken, params) => applicationsApi.listForRequirement(authToken, activeJobId, params),
      token,
    )
      .then((result) => {
        if (!active) return;
        setApplications(result);
        setApplicationFetchState({ key: applicationsRequestKey, status: 'ready' });
      })
      .catch((requestError) => {
        if (active) {
          setApplicationFetchState({
            key: applicationsRequestKey,
            status: 'error',
            error: getLoadErrorMessage(requestError),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [activeJobId, applicationsRequestKey, hasEmployerAccess, jobsLoadState, token]);

  function retryLoading() {
    if (jobsLoadState === 'error') setJobsReloadKey((key) => key + 1);
    else setApplicationsReloadKey((key) => key + 1);
  }

  function requestReview(application, decision) {
    if (
      reviewInProgressRef.current
      || application?.status !== APPLICATION_STATUS.PENDING
      || !itemId(application)
    ) {
      return;
    }
    setActionError('');
    setSuccessMessage('');
    setReviewAction({ id: itemId(application), decision });
  }

  async function confirmReview() {
    if (!pendingReviewApplication || reviewInProgressRef.current) return;

    reviewInProgressRef.current = true;
    setIsReviewing(true);
    setActionError('');
    const { id, decision } = reviewAction;
    try {
      const updatedApplication = decision === APPLICATION_STATUS.ACCEPTED
        ? await applicationsApi.accept(token, id)
        : await applicationsApi.reject(token, id);
      setApplications((current) => current.map((application) => (
        String(itemId(application)) === String(id)
          ? {
            ...application,
            ...updatedApplication,
            requirement: application.requirement,
            worker: application.worker,
          }
          : application
      )));
      setSuccessMessage(
        decision === APPLICATION_STATUS.ACCEPTED
          ? t('applications.acceptedMessage', 'Application accepted.')
          : t('applications.rejectedMessage', 'Application rejected.'),
      );
      setReviewAction(null);
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError));
    } finally {
      reviewInProgressRef.current = false;
      setIsReviewing(false);
    }
  }

  function onHiringCreated(hiring) {
    setHirings((current) => [hiring, ...current]);
    setSelectedHiringApplication(null);
    setSuccessMessage(t('applications.hiringCreated', 'Hiring offer created.'));
  }

  async function openChat(application) {
    const id = itemId(application);
    if (!id || chatOpeningId) return;
    setChatOpeningId(id);
    setActionError('');
    try {
      const conversation = await openApplicationConversation(token, id);
      navigate(`/chats/${itemId(conversation)}`);
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError));
    } finally {
      setChatOpeningId(null);
    }
  }

  const hiringRequirement = selectedHiringApplication?.requirement ?? selectedJob;
  const hiringWorker = selectedHiringApplication?.worker;
  const workerForOffer = hiringWorker && {
    ...hiringWorker,
    id: itemId(hiringWorker),
    displayName: hiringWorker.userId?.name
      ?? hiringWorker.name
      ?? hiringWorker.displayName
      ?? 'Worker',
  };

  if (!hasEmployerAccess) {
    return (
      <main className="dashboard-page">
        <EmployerApplicationsHeader />
        <section className="profile-content job-content">
          <Link className="profile-back-link" to="/dashboard"><ArrowLeft size={15} /> {t('navigation.dashboard', 'Dashboard')}</Link>
          <div className="job-state-card mt-6" role="alert">
            <h1 className="m-0 text-xl font-semibold text-[#18372e]">{t('applications.employerAccessRequired', 'Employer access required')}</h1>
            <p>{t('applications.employerProfileToReview', 'You need an employer profile to review received applications.')}</p>
            <Link className="profile-secondary-button" to="/profiles/employer">{t('applications.setUpEmployer', 'Set up employer profile')}</Link>
          </div>
        </section>
      </main>
    );
  }

  const loadState = jobsLoadState === 'error' || jobsLoadState === 'loading'
    ? jobsLoadState
    : activeJobId
      ? applicationsLoadState
      : 'ready';
  const loadError = jobsLoadState === 'error'
    ? currentJobFetchState?.error
    : currentApplicationFetchState?.error;

  return (
    <main className="dashboard-page">
      <EmployerApplicationsHeader />
      <section className="profile-content job-content">
        <Link className="profile-back-link" to="/dashboard"><ArrowLeft size={15} /> {t('navigation.dashboard', 'Dashboard')}</Link>
        <div className="job-page-title">
          <div>
            <p className="form-eyebrow">{t('applications.manageHiring', 'Manage your hiring')}</p>
            <h1>{t('applications.received', 'Received applications')}</h1>
            <p className="dashboard-description">{t('applications.reviewPostedJobApplicants', 'Review applicants for the jobs you have posted.')}</p>
          </div>
          <Link className="profile-secondary-button" to="/employer/jobs">
            <BriefcaseBusiness size={16} /> {t('navigation.myJobs', 'My posted jobs')}
          </Link>
        </div>

        {jobsLoadState === 'ready' && jobs.length > 1 && (
          <div className="mb-5 max-w-xl">
            <label className="mb-2 block text-sm font-semibold text-[#365248]" htmlFor="application-job-filter">
              {t('applications.filterByJob', 'Filter by job')}
            </label>
            <select
              id="application-job-filter"
              className="min-h-11 w-full rounded-lg border border-[#dce5df] bg-white px-3 text-sm text-[#365248] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#458568]"
              value={String(activeJobId ?? '')}
              onChange={(event) => {
                setSelectedJobId(event.target.value);
                setStatusFilter('all');
                setSelectedApplicationId(null);
              }}
            >
              {jobs.map((job) => (
                <option key={itemId(job)} value={itemId(job)}>{job.title}</option>
              ))}
            </select>
          </div>
        )}

        {jobsLoadState === 'ready' && activeJobId && (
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
                onClick={() => setStatusFilter(value)}
              >
                {t(key)}
              </button>
            ))}
          </div>
        )}

        {loadState === 'loading' && <LoadingState message={t('applications.loadingEmployer', 'Loading employer applications...')} />}
        {loadState === 'error' && <ErrorState message={
          loadError === 'The list response was incomplete. Please try again.'
            ? t('states.incompleteList', loadError)
            : loadError
        } onRetry={retryLoading} />}
        {loadState === 'ready' && successMessage && (
          <div className="mb-5 rounded-xl border border-[#b8dfc7] bg-[#f3fbf5] px-4 py-3 text-sm font-medium text-[#246340]" role="status">
            {successMessage === t('applications.hiringCreated', 'Hiring offer created.')
              ? <>{successMessage} <Link className="font-semibold underline" to="/employer/hirings">{t('applications.viewHiringAgreements', 'View hiring agreements')}</Link></>
              : successMessage}
          </div>
        )}
        {loadState === 'ready' && actionError && (
          <div className="mb-5">
            <ErrorState message={actionError} />
          </div>
        )}
        {loadState === 'ready' && jobs.length === 0 && (
          <EmptyState
            title={t('applications.noJobsPosted', 'No jobs posted yet')}
            description={t('applications.postToReceive', 'Post a job to start receiving applications from workers.')}
            action={<Link className="profile-secondary-button" to="/jobs/new">{t('navigation.postJob', 'Post a job')}</Link>}
          />
        )}
        {loadState === 'ready' && jobs.length > 0 && visibleApplications.length === 0 && (
          <EmptyState
            title={applications.length === 0
              ? t('applications.noApplications', 'No applications yet')
              : t('applications.noStatusApplications', 'No {{status}} applications')
                .replace('{{status}}', t(`status.${statusFilter.toLowerCase()}`, statusFilter))}
            description={applications.length === 0
              ? t('applications.applicationsForJob', 'Applications for {{title}} will appear here.')
                .replace('{{title}}', selectedJob?.title ?? t('jobs.thisJob', 'this job'))
              : t('applications.noApplicationsForStatus', 'There are no applications with this status for the selected job.')}
            action={applications.length > 0 && statusFilter !== 'all'
              ? (
                <button
                  className="profile-secondary-button"
                  type="button"
                  onClick={() => setStatusFilter('all')}
                >
                  {t('applications.viewAll', 'View all applications')}
                </button>
              )
              : null}
          />
        )}
        {loadState === 'ready' && visibleApplications.length > 0 && (
          <div className="grid gap-4">
            {visibleApplications.map((application) => (
              <ApplicationCard
                key={itemId(application)}
                application={application}
                requirement={selectedJob}
                role="employer"
                isLoading={
                  isReviewing
                  || String(chatOpeningId) === String(itemId(application))
                }
                onViewDetails={(item) => setSelectedApplicationId(itemId(item))}
                onAccept={(item) => requestReview(item, APPLICATION_STATUS.ACCEPTED)}
                onReject={(item) => requestReview(item, APPLICATION_STATUS.REJECTED)}
                onInitiateHiring={setSelectedHiringApplication}
                onOpenChat={openChat}
                hasHiring={hirings.some((hiring) => matchesHiring(hiring, itemId(application)))}
              />
            ))}
          </div>
        )}
      </section>

      {selectedApplication && (
        <ApplicationDetailsModal
          isOpen
          application={selectedApplication}
          requirement={selectedJob}
          role="employer"
          isLoading={isReviewing}
          onClose={() => setSelectedApplicationId(null)}
          onAccept={(item) => requestReview(item, APPLICATION_STATUS.ACCEPTED)}
          onReject={(item) => requestReview(item, APPLICATION_STATUS.REJECTED)}
        />
      )}

      {selectedHiringApplication && workerForOffer && (
        <HiringOfferForm
          isOpen
          onClose={() => setSelectedHiringApplication(null)}
          worker={workerForOffer}
          jobId={referenceId(hiringRequirement)}
          applicationId={itemId(selectedHiringApplication)}
          defaultTitle={hiringRequirement?.title ?? ''}
          onSuccess={onHiringCreated}
        />
      )}

      <ConfirmationDialog
        isOpen={Boolean(pendingReviewApplication)}
        title={reviewAction?.decision === APPLICATION_STATUS.ACCEPTED
          ? t('applications.acceptTitle', 'Accept this application?')
          : t('applications.rejectTitle', 'Reject this application?')}
        message={reviewAction?.decision === APPLICATION_STATUS.ACCEPTED
          ? t('applications.acceptMessage', 'Are you sure you want to accept this application?')
          : t('applications.rejectMessage', 'Are you sure you want to reject this application?')}
        confirmLabel={reviewAction?.decision === APPLICATION_STATUS.ACCEPTED
          ? t('applications.accept', 'Accept application')
          : t('applications.reject', 'Reject application')}
        cancelLabel={t('common.cancel', 'Cancel')}
        variant={reviewAction?.decision === APPLICATION_STATUS.REJECTED ? 'danger' : 'primary'}
        isLoading={isReviewing}
        onConfirm={confirmReview}
        onCancel={() => setReviewAction(null)}
      />
    </main>
  );
}

export default EmployerApplicationsPage;
