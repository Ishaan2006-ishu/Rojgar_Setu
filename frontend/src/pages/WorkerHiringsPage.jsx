import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, BriefcaseBusiness, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getApiErrorMessage } from '../api/auth.js';
import { useAuth } from '../auth/useAuth.js';
import { useLanguage } from '../i18n/useLanguage.js';
import { HiringCard } from '../components/hirings/HiringCard.jsx';
import { HiringDetailsModal } from '../components/hirings/HiringDetailsModal.jsx';
import {
  getHiringById,
  getWorkerHirings,
  HIRING_STATUSES,
  markServiceCompleted,
  respondToHiring,
  updateHiringStatus,
} from '../services/hirings.js';

const STATUS_FILTERS = ['All', ...HIRING_STATUSES];

function statusLabel(t, status) {
  return status === 'All' ? t('common.all', 'All') : t(`status.${status.toLowerCase()}`, status);
}

function hiringId(hiring) {
  return hiring?._id ?? hiring?.id;
}

function isHiringPage(result) {
  return Array.isArray(result?.data)
    && Number.isInteger(result?.meta?.totalPages)
    && result.meta.totalPages >= 0;
}

function LoadingState({ message }) {
  const { t } = useLanguage();
  return (
    <div className="profile-skeleton" role="status" aria-label={message ?? t('hirings.loadingWorkerHirings', 'Loading hiring offers and agreements…')}>
      <span />
      <span />
      <span />
    </div>
  );
}

function ErrorState({ message, onRetry }) {
  const { t } = useLanguage();
  return (
    <div className="profile-load-error" role="alert">
      <p>{message}</p>
      <button className="profile-secondary-button" type="button" onClick={onRetry}>
        {t('common.retry', 'Try again')}
      </button>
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

function HiringPageHeader() {
  const { t } = useLanguage();
  return (
    <header className="dashboard-header">
      <Link className="brand dashboard-brand" to="/dashboard">
        <span className="brand-mark">
          <BriefcaseBusiness size={20} strokeWidth={2.2} />
        </span>
        <span className="brand-name">Rojgar Setu</span>
      </Link>
      <nav className="job-nav" aria-label={t('navigation.hiringNavigation', 'Hiring navigation')}>
        <Link to="/jobs">{t('navigation.jobs', 'Browse jobs')}</Link>
        <Link to="/dashboard">{t('navigation.dashboard', 'Dashboard')}</Link>
      </nav>
    </header>
  );
}

export function WorkerHiringsPage() {
  const { t } = useLanguage();
  const { token, user } = useAuth();
  const hasWorkerCapability = Boolean(user?.capabilities?.includes('worker'));
  const [hirings, setHirings] = useState([]);
  const [loadState, setLoadState] = useState('loading');
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [statusFilter, setStatusFilter] = useState('All');
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const actionInProgressRef = useRef(false);
  const [feedback, setFeedback] = useState(null);
  const [selectedHiring, setSelectedHiring] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const detailsRequest = useRef(0);

  useEffect(() => {
    if (!hasWorkerCapability) return undefined;
    let active = true;

    async function loadAllHirings() {
      setLoadState('loading');
      setLoadError('');
      try {
        const firstPage = await getWorkerHirings(token, { page: 1, limit: 50 });
        if (!isHiringPage(firstPage)) {
          throw new Error(t('states.incompleteList', 'The list response was incomplete. Please try again.'));
        }
        const totalPages = firstPage.meta.totalPages;
        const remainingPages = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, index) =>
            getWorkerHirings(token, { page: index + 2, limit: 50 })),
        );
        if (!remainingPages.every(isHiringPage)) {
          throw new Error(t('states.incompleteList', 'The list response was incomplete. Please try again.'));
        }
        const records = [firstPage, ...remainingPages].flatMap((page) => page.data);
        if (active) {
          setHirings(records);
          setLoadError('');
          setLoadState('ready');
        }
      } catch (requestError) {
        if (active) {
          setLoadError(requestError.message === t('states.incompleteList', 'The list response was incomplete. Please try again.')
            ? requestError.message
            : getApiErrorMessage(requestError));
          setLoadState('error');
        }
      }
    }

    loadAllHirings();
    return () => { active = false; };
  }, [hasWorkerCapability, reloadKey, t, token]);

  async function viewDetails(hiring) {
    const requestId = ++detailsRequest.current;
    setSelectedHiring(hiring);
    setDetailsLoading(true);
    try {
      const details = await getHiringById(token, hiringId(hiring));
      if (detailsRequest.current === requestId) setSelectedHiring(details);
    } catch (requestError) {
      if (detailsRequest.current === requestId) {
        setFeedback({ type: 'error', message: getApiErrorMessage(requestError) });
      }
    } finally {
      if (detailsRequest.current === requestId) setDetailsLoading(false);
    }
  }

  async function refreshSelectedHiring() {
    if (!selectedHiring) return;
    const updated = await getHiringById(token, hiringId(selectedHiring));
    setSelectedHiring(updated);
    setHirings((current) =>
      current.map((item) =>
        String(hiringId(item)) === String(hiringId(updated)) ? updated : item,
      ),
    );
  }

  function closeDetails() {
    detailsRequest.current += 1;
    setSelectedHiring(null);
    setDetailsLoading(false);
  }

  async function applyHiringUpdate(id, nextStatus, request) {
    if (actionInProgressRef.current || actionLoadingId) return;
    const original = hirings.find((item) => String(hiringId(item)) === String(id));
    if (!original) return;

    actionInProgressRef.current = true;
    setFeedback(null);
    setActionLoadingId(id);
    setHirings((current) =>
      current.map((item) =>
        String(hiringId(item)) === String(id)
          ? { ...item, status: nextStatus }
          : item,
      ),
    );

    try {
      const updated = await request();
      setHirings((current) =>
        current.map((item) =>
          String(hiringId(item)) === String(id) ? updated : item,
        ),
      );
      setSelectedHiring((current) =>
        current && String(hiringId(current)) === String(id) ? updated : current,
      );
      setFeedback({
        type: 'success',
        message: nextStatus === 'Accepted'
          ? t('hirings.offerAccepted', 'Hiring offer accepted.')
          : nextStatus === 'Rejected'
            ? t('hirings.offerRejected', 'Hiring offer rejected.')
            : t('hirings.cancelled', 'Hiring agreement cancelled.'),
      });
    } catch (requestError) {
      setHirings((current) =>
        current.map((item) =>
          String(hiringId(item)) === String(id) ? original : item,
        ),
      );
      setFeedback({ type: 'error', message: getApiErrorMessage(requestError) });
    } finally {
      actionInProgressRef.current = false;
      setActionLoadingId(null);
    }
  }

  function respond(id, decision) {
    return applyHiringUpdate(
      id,
      decision,
      () => respondToHiring(token, id, decision),
    );
  }

  function changeStatus(id, nextStatus) {
    return applyHiringUpdate(
      id,
      nextStatus,
      () => updateHiringStatus(token, id, nextStatus),
    );
  }

  async function completeService(id) {
    if (actionInProgressRef.current || actionLoadingId) return;
    const original = hirings.find((item) => String(hiringId(item)) === String(id));
    if (!original) return;

    actionInProgressRef.current = true;
    setFeedback(null);
    setActionLoadingId(id);
    try {
      const updated = await markServiceCompleted(token, id);
      setHirings((current) =>
        current.map((item) =>
          String(hiringId(item)) === String(id) ? updated : item,
        ),
      );
      setSelectedHiring((current) =>
        current && String(hiringId(current)) === String(id) ? updated : current,
      );
      setFeedback({
        type: 'success',
        message: t(
          'hirings.awaitingEmployerConfirmation',
          'Service marked complete. Awaiting employer confirmation.',
        ),
      });
    } catch (requestError) {
      setFeedback({ type: 'error', message: getApiErrorMessage(requestError) });
    } finally {
      actionInProgressRef.current = false;
      setActionLoadingId(null);
    }
  }

  const visibleHirings = hirings.filter(
    (hiring) => statusFilter === 'All' || hiring.status === statusFilter,
  );
  const counts = {
    pending: hirings.filter((hiring) => hiring.status === 'Pending').length,
    accepted: hirings.filter((hiring) => hiring.status === 'Accepted').length,
    active: hirings.filter((hiring) => hiring.status === 'Active').length,
    completed: hirings.filter((hiring) => hiring.status === 'Completed').length,
  };

  return (
    <main className="dashboard-page">
      <HiringPageHeader />
      <section className="profile-content job-content">
        <Link className="profile-back-link" to="/dashboard">
          <ArrowLeft size={15} aria-hidden="true" /> {t('navigation.dashboard', 'Dashboard')}
        </Link>

        {!hasWorkerCapability ? (
          <EmptyState
            title={t('hirings.workerAccessTitle', 'Worker access required')}
            description={t('hirings.workerAccessDescription', 'You need worker capability to view hiring offers and agreements.')}
            action={<Link className="profile-secondary-button" to="/dashboard">{t('hirings.returnDashboard', 'Return to dashboard')}</Link>}
          />
        ) : (
          <>
            <div className="job-page-title">
              <div>
                <p className="form-eyebrow">{t('hirings.forWorkers', 'For workers')}</p>
                <h1>{t('hirings.workerOffersTitle', 'Hiring offers and agreements')}</h1>
                <p className="dashboard-description">
                  {t('hirings.workerDescription', 'Review offers and keep track of your work agreements.')}
                </p>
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

            <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label={t('hirings.summary', 'Hiring summary')}>
              <div className="dashboard-card">
                <div>
                  <p className="m-0 text-xs font-semibold uppercase tracking-wide text-[#71817a]">{t('hirings.receivedPendingOffers', 'Received pending offers')}</p>
                  <p className="m-0 mt-2 text-2xl font-bold text-[#8a5a08]">{counts.pending}</p>
                </div>
              </div>
              <div className="dashboard-card">
                <div>
                  <p className="m-0 text-xs font-semibold uppercase tracking-wide text-[#71817a]">{t('hirings.accepted', 'Accepted')}</p>
                  <p className="m-0 mt-2 text-2xl font-bold text-[#2563a6]">{counts.accepted}</p>
                </div>
              </div>
              <div className="dashboard-card">
                <div>
                  <p className="m-0 text-xs font-semibold uppercase tracking-wide text-[#71817a]">{t('hirings.activeAgreements', 'Active agreements')}</p>
                  <p className="m-0 mt-2 text-2xl font-bold text-[#176345]">{counts.active}</p>
                </div>
              </div>
              <div className="dashboard-card">
                <div>
                  <p className="m-0 text-xs font-semibold uppercase tracking-wide text-[#71817a]">{t('hirings.completed', 'Completed')}</p>
                  <p className="m-0 mt-2 text-2xl font-bold text-[#514a8c]">{counts.completed}</p>
                </div>
              </div>
            </section>

            <div
              className="mt-6 flex flex-wrap gap-2"
              role="tablist"
              aria-label={t('hirings.filterOffers', 'Filter hiring offers by status')}
            >
              {STATUS_FILTERS.map((status) => {
                const isSelected = statusFilter === status;
                return (
                  <button
                    key={status}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`rounded-full border px-3 py-2 text-sm font-semibold transition-colors ${
                      isSelected
                        ? 'border-[#176345] bg-[#eaf6ed] text-[#176345]'
                        : 'border-[#dce5df] bg-white text-[#53675d] hover:bg-[#f5f8f6]'
                    }`}
                    onClick={() => setStatusFilter(status)}
                  >
                    {statusLabel(t, status)}
                  </button>
                );
              })}
            </div>

            <div className="mt-5">
              {loadState === 'loading' && <LoadingState />}
              {loadState === 'error' && (
                <ErrorState
                  message={loadError}
                  onRetry={() => setReloadKey((current) => current + 1)}
                />
              )}
              {loadState === 'ready' && hirings.length === 0 && (
                <EmptyState
                  title={t('hirings.noOffers', 'No hiring offers or agreements yet')}
                  description={t('hirings.noOffersDescription', 'Offers from employers will appear here when they’re ready for your response.')}
                />
              )}
              {loadState === 'ready' && hirings.length > 0 && visibleHirings.length === 0 && (
                <EmptyState
                  title={t('hirings.noStatusOffers', 'No {{status}} offers or agreements')
                    .replace('{{status}}', statusLabel(t, statusFilter).toLowerCase())}
                  description={t('hirings.chooseOtherFilter', 'Choose another status filter to see more agreements.')}
                  action={
                    <button
                      className="profile-secondary-button"
                      type="button"
                      onClick={() => setStatusFilter('All')}
                    >
                      {t('hirings.showAll', 'Show all agreements')}
                    </button>
                  }
                />
              )}
              {loadState === 'ready' && visibleHirings.length > 0 && (
                <div className="employer-job-list">
                  {visibleHirings.map((hiring) => (
                    <HiringCard
                      key={hiringId(hiring)}
                      hiring={hiring}
                      role="worker"
                      onViewDetails={viewDetails}
                      onRespond={respond}
                      onStatusChange={changeStatus}
                      onMarkCompleted={completeService}
                      isActionLoading={Boolean(actionLoadingId)}
                    />
                  ))}
                </div>
              )}
            </div>

            {detailsLoading && (
              <p className="profile-account-note" role="status">
                {t('hirings.loadingDetails', 'Loading complete agreement details…')}
              </p>
            )}
            {selectedHiring && (
              <HiringDetailsModal
                isOpen
                hiring={selectedHiring}
                role="worker"
                token={token}
                onUpdated={refreshSelectedHiring}
                onClose={closeDetails}
              />
            )}
          </>
        )}
      </section>
    </main>
  );
}
