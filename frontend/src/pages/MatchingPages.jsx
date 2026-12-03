import { useEffect, useState } from 'react';
import { ArrowLeft, BriefcaseBusiness } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { getApiErrorMessage } from '../api/auth.js';
import { useAuth } from '../auth/useAuth.js';
import {
  RecommendedJobCard,
  RecommendedWorkerCard,
  RecommendationSection,
} from '../components/recommendations/RecommendationComponents.jsx';
import { useLanguage } from '../i18n/useLanguage.js';
import { invitationsApi } from '../services/invitations.js';
import { jobsApi } from '../services/jobs.js';
import { getMatchedJobs, getMatchedWorkers } from '../services/matching.js';

const PAGE_SIZE = 20;

function recordId(record) {
  return record?._id ?? record?.id;
}

function scoreOf(record) {
  const score = Number(record?.match?.score);
  return Number.isFinite(score) ? score : 0;
}

function MatchingHeader({ currentPath, children }) {
  const { t } = useLanguage();
  return (
    <header className="dashboard-header">
      <Link className="brand dashboard-brand" to="/dashboard">
        <span className="brand-mark"><BriefcaseBusiness size={20} /></span>
        <span className="brand-name">Rojgar Setu</span>
      </Link>
      <nav className="job-nav" aria-label={t('navigation.jobNavigation', 'Job navigation')}>
        <Link to="/jobs">{t('navigation.jobs', 'Browse jobs')}</Link>
        {children && <Link aria-current="page" to={currentPath}>{children}</Link>}
      </nav>
    </header>
  );
}

export function WorkerRecommendedJobsPage() {
  const { t } = useLanguage();
  const { token } = useAuth();
  const [jobs, setJobs] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    getMatchedJobs(token, { page, limit: PAGE_SIZE })
      .then((response) => {
        if (!Array.isArray(response?.data) || !Number.isInteger(response?.meta?.totalPages)) {
          throw new Error(t('states.incompleteList', 'The list response was incomplete. Please try again.'));
        }
        if (!active) return;
        setJobs([...response.data].sort((left, right) => scoreOf(right) - scoreOf(left)));
        setTotalPages(response.meta.totalPages);
        setStatus('ready');
        setError('');
      })
      .catch((requestError) => {
        if (!active) return;
        setJobs([]);
        setTotalPages(0);
        setError(requestError.message === t('states.incompleteList', 'The list response was incomplete. Please try again.')
          ? requestError.message
          : getApiErrorMessage(requestError));
        setStatus('error');
      });
    return () => { active = false; };
  }, [page, reloadKey, t, token]);

  useEffect(() => {
    const refreshOnFocus = () => {
      setStatus('loading');
      setReloadKey((key) => key + 1);
    };
    window.addEventListener('focus', refreshOnFocus);
    return () => window.removeEventListener('focus', refreshOnFocus);
  }, []);

  return (
    <main className="dashboard-page">
      <MatchingHeader currentPath="/jobs/recommended" />
      <section className="profile-content job-content">
        <Link className="profile-back-link" to="/jobs">
          <ArrowLeft size={15} /> {t('matching.returnToJobs', 'Back to jobs')}
        </Link>
        <div className="mb-5 flex flex-wrap justify-end">
          <Link className="profile-secondary-button" to="/jobs/discover">{t('jobs.discoverJobs', 'Discover jobs')}</Link>
        </div>
        <RecommendationSection
          title={t('matching.recommendations', 'Recommended jobs')}
          description={t('matching.recommendationsDescription', 'Open jobs ranked by how well they match your profile.')}
          status={status}
          loadingText={t('matching.loadingRecommendations', 'Loading recommendations…')}
          error={error}
          emptyText={t('matching.noRecommendations', 'No job recommendations yet. Complete your worker profile and check back.')}
          onRetry={() => {
              setStatus('loading');
              setReloadKey((key) => key + 1);
            }}
        >
        {status === 'ready' && jobs.length > 0 && (
          <>
            <div className="job-list-grid recommendation-grid">
              {jobs.map((job) => <RecommendedJobCard job={job} key={recordId(job)} />)}
            </div>
            {totalPages > 1 && (
              <nav className="discovery-pagination" aria-label={t('matching.pagination', 'Recommendation pages')}>
                <button className="profile-secondary-button" type="button" disabled={page <= 1} onClick={() => {
                  setStatus('loading');
                  setPage((current) => current - 1);
                }}>
                  {t('discovery.previous', 'Previous')}
                </button>
                <span>{t('common.page', 'Page')} {page} {t('common.of', 'of')} {totalPages}</span>
                <button className="profile-secondary-button" type="button" disabled={page >= totalPages} onClick={() => {
                  setStatus('loading');
                  setPage((current) => current + 1);
                }}>
                  {t('discovery.next', 'Next')}
                </button>
              </nav>
            )}
          </>
        )}
        </RecommendationSection>
      </section>
    </main>
  );
}

export function EmployerMatchedWorkersPage() {
  const { jobId } = useParams();
  const { t } = useLanguage();
  const { token } = useAuth();
  const [job, setJob] = useState(null);
  const [workers, setWorkers] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [invitationStates, setInvitationStates] = useState({});

  useEffect(() => {
    let active = true;
    Promise.all([
      jobsApi.getById(token, jobId),
      getMatchedWorkers(token, jobId, { page, limit: PAGE_SIZE }),
    ])
      .then(([jobResult, response]) => {
        if (!Array.isArray(response?.data) || !Number.isInteger(response?.meta?.totalPages)) {
          throw new Error(t('states.incompleteList', 'The list response was incomplete. Please try again.'));
        }
        if (!active) return;
        setJob(jobResult);
        setWorkers([...response.data].sort((left, right) => scoreOf(right) - scoreOf(left)));
        setTotalPages(response.meta.totalPages);
        setStatus('ready');
        setError('');
      })
      .catch((requestError) => {
        if (!active) return;
        setJob(null);
        setWorkers([]);
        setError(requestError.message === t('states.incompleteList', 'The list response was incomplete. Please try again.')
          ? requestError.message
          : getApiErrorMessage(requestError));
        setStatus('error');
      });
    return () => { active = false; };
  }, [jobId, page, reloadKey, t, token]);

  useEffect(() => {
    const refreshOnFocus = () => {
      setStatus('loading');
      setReloadKey((key) => key + 1);
    };
    window.addEventListener('focus', refreshOnFocus);
    return () => window.removeEventListener('focus', refreshOnFocus);
  }, []);

  async function sendInvitation(worker) {
    const workerId = recordId(worker);
    if (!workerId || invitationStates[workerId] === 'sending' || invitationStates[workerId] === 'sent') return;

    setInvitationStates((current) => {
      const next = { ...current, [workerId]: 'sending' };
      delete next[`${workerId}:error`];
      return next;
    });
    try {
      await invitationsApi.send(token, jobId, { workerProfileId: workerId });
      setInvitationStates((current) => ({ ...current, [workerId]: 'sent' }));
    } catch (requestError) {
      setInvitationStates((current) => ({
        ...current,
        [workerId]: 'error',
        [`${workerId}:error`]: getApiErrorMessage(requestError),
      }));
    }
  }

  return (
    <main className="dashboard-page">
      <MatchingHeader currentPath={`/employer/jobs/${jobId}/matches`}>
        {t('matching.matchedWorkers', 'Recommended workers')}
      </MatchingHeader>
      <section className="profile-content job-content">
        <Link className="profile-back-link" to="/employer/jobs">
          <ArrowLeft size={15} /> {t('navigation.myJobs', 'My posted jobs')}
        </Link>
        <RecommendationSection
          title={job?.title ?? t('jobs.title', 'Jobs')}
          description={t('matching.matchedWorkersDescription', 'Active worker profiles ranked for this job.')}
          status={status}
          loadingText={t('matching.loadingWorkers', 'Finding matching workers…')}
          error={error}
          emptyText={t('matching.noMatchedWorkers', 'No matching workers found for this job.')}
          onRetry={() => {
              setStatus('loading');
              setReloadKey((key) => key + 1);
            }}
        >
        {status === 'ready' && workers.length > 0 && (
          <>
            <div className="job-list-grid recommendation-grid">
              {workers.map((worker) => {
                const workerId = recordId(worker);
                return (
                  <RecommendedWorkerCard
                    key={workerId}
                    worker={worker}
                    inviteState={invitationStates[workerId] ?? 'idle'}
                    inviteError={invitationStates[`${workerId}:error`] ?? ''}
                    onInvite={sendInvitation}
                  />
                );
              })}
            </div>
            {totalPages > 1 && (
              <nav className="discovery-pagination" aria-label={t('matching.pagination', 'Recommendation pages')}>
                <button className="profile-secondary-button" type="button" disabled={page <= 1} onClick={() => {
                  setStatus('loading');
                  setPage((current) => current - 1);
                }}>
                  {t('discovery.previous', 'Previous')}
                </button>
                <span>{t('common.page', 'Page')} {page} {t('common.of', 'of')} {totalPages}</span>
                <button className="profile-secondary-button" type="button" disabled={page >= totalPages} onClick={() => {
                  setStatus('loading');
                  setPage((current) => current + 1);
                }}>
                  {t('discovery.next', 'Next')}
                </button>
              </nav>
            )}
          </>
        )}
        </RecommendationSection>
      </section>
    </main>
  );
}
