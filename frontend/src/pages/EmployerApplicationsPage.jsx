import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BriefcaseBusiness, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getApiErrorMessage } from '../api/auth.js';
import { useAuth } from '../auth/useAuth.js';
import { ApplicationCard } from '../components/applications/ApplicationCard.jsx';
import { HiringOfferForm } from '../components/hirings/HiringOfferForm.jsx';
import { jobsApi } from '../services/jobs.js';
import { applicationsApi } from '../services/applications.js';
import { getEmployerHirings } from '../services/hirings.js';

const APPLICATION_FILTERS = ['All', 'pending', 'accepted', 'rejected'];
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

function matchesHiring(hiring, applicationId) {
  return ACTIVE_HIRING_STATUSES.has(hiring.status)
    && String(referenceId(hiring.applicationId)) === String(applicationId);
}

function LoadingState() {
  return (
    <div className="profile-skeleton" role="status" aria-label="Loading applications">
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
      <nav className="job-nav" aria-label="Employer application navigation">
        <Link to="/employer/jobs">My posted jobs</Link>
        <Link to="/dashboard">Dashboard</Link>
      </nav>
    </header>
  );
}

export function EmployerApplicationsPage() {
  const { token, user } = useAuth();
  const hasEmployerCapability = Boolean(user?.capabilities?.includes('employer'));
  const [requirements, setRequirements] = useState([]);
  const [applications, setApplications] = useState([]);
  const [hirings, setHirings] = useState([]);
  const [loadState, setLoadState] = useState('loading');
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedRequirement, setSelectedRequirement] = useState('all');
  const [statusFilter, setStatusFilter] = useState('All');
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [selectedApplication, setSelectedApplication] = useState(null);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    if (!hasEmployerCapability) return undefined;
    let active = true;

    async function loadPage() {
      setLoadState('loading');
      setLoadError('');
      try {
        const [employerRequirements, hiringRecords] = await Promise.all([
          fetchAllPages((page) => jobsApi.listMine(token, { page, limit: 50 })),
          fetchAllPages((page) => getEmployerHirings(token, { page, limit: 50 })),
        ]);
        const applicationPages = await Promise.all(
          employerRequirements.map(async (requirement) => {
            const records = await fetchAllPages((page) =>
              applicationsApi.listForRequirement(token, recordId(requirement), {
                page,
                limit: 50,
              }),
            );
            return records.map((application) => ({ ...application, requirement }));
          }),
        );
        if (active) {
          setRequirements(employerRequirements);
          setApplications(applicationPages.flat());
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

  async function updateApplicationStatus(id, status) {
    if (actionLoadingId) return;
    const original = applications.find((item) => String(recordId(item)) === String(id));
    if (!original) return;

    setFeedback(null);
    setActionLoadingId(id);
    setApplications((current) =>
      current.map((item) => String(recordId(item)) === String(id)
        ? { ...item, status }
        : item),
    );
    try {
      const updated = await applicationsApi.updateStatus(token, id, status);
      setApplications((current) =>
        current.map((item) => String(recordId(item)) === String(id)
          ? { ...item, ...updated, worker: item.worker, requirement: item.requirement }
          : item),
      );
      setFeedback({ type: 'success', message: `Application ${status}.` });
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
    () => applications.filter((application) => {
      const matchesStatus = statusFilter === 'All'
        || normalizeStatus(application.status) === statusFilter;
      const matchesRequirement = selectedRequirement === 'all'
        || String(referenceId(application.requirement)) === selectedRequirement;
      return matchesStatus && matchesRequirement;
    }),
    [applications, selectedRequirement, statusFilter],
  );

  function openHiringOffer(application) {
    setSelectedApplication(application);
  }

  function closeHiringOffer() {
    setSelectedApplication(null);
  }

  function onHiringCreated(hiring) {
    setHirings((current) => [hiring, ...current]);
    setSelectedApplication(null);
    setFeedback({
      type: 'success',
      message: 'Hiring offer created. ',
      showHiringLink: true,
    });
  }

  const selectedJob = selectedApplication?.requirement;
  const selectedWorker = selectedApplication?.worker;
  const workerForOffer = selectedWorker && {
    ...selectedWorker,
    id: recordId(selectedWorker),
    displayName: selectedWorker.userId?.name
      ?? selectedWorker.displayName
      ?? 'Worker',
  };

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
            description="You need employer capability to review applications."
            action={<Link className="profile-secondary-button" to="/dashboard">Return to dashboard</Link>}
          />
        ) : (
          <>
            <div className="job-page-title">
              <div>
                <p className="form-eyebrow">For employers</p>
                <h1>Applications</h1>
                <p className="dashboard-description">Review applicants for your posted jobs.</p>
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

            {requirements.length > 1 && (
              <label className="profile-field mt-5 max-w-xl" htmlFor="application-job-filter">
                <span>Filter by job</span>
                <select
                  id="application-job-filter"
                  value={selectedRequirement}
                  onChange={(event) => setSelectedRequirement(event.target.value)}
                >
                  <option value="all">All jobs</option>
                  {requirements.map((requirement) => (
                    <option key={recordId(requirement)} value={recordId(requirement)}>
                      {requirement.title}
                    </option>
                  ))}
                </select>
              </label>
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
                <ErrorState message={loadError} onRetry={() => setReloadKey((key) => key + 1)} />
              )}
              {loadState === 'ready' && applications.length === 0 && (
                <EmptyState
                  title="No applications yet"
                  description="Applications for your open jobs will appear here."
                  action={<Link className="profile-secondary-button" to="/employer/jobs">View posted jobs</Link>}
                />
              )}
              {loadState === 'ready' && applications.length > 0 && visibleApplications.length === 0 && (
                <EmptyState
                  title="No matching applications"
                  description="Try another status or job filter."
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
                        isActionLoading={String(actionLoadingId) === String(id)}
                        onStatusChange={updateApplicationStatus}
                        onInitiateHiring={openHiringOffer}
                        hasHiring={hirings.some((hiring) => matchesHiring(hiring, id))}
                      />
                    );
                  })}
                </div>
              )}
            </div>

            {selectedApplication && workerForOffer && (
              <HiringOfferForm
                isOpen
                onClose={closeHiringOffer}
                worker={workerForOffer}
                jobId={referenceId(selectedJob)}
                applicationId={recordId(selectedApplication)}
                defaultTitle={selectedJob?.title || ''}
                onSuccess={onHiringCreated}
              />
            )}
          </>
        )}
      </section>
    </main>
  );
}
