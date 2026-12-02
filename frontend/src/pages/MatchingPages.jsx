import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, BriefcaseBusiness, MapPin, UserRound } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { getApiErrorMessage } from '../api/auth.js';
import { useAuth } from '../auth/useAuth.js';
import { useLanguage } from '../i18n/useLanguage.js';
import { jobsApi } from '../services/jobs.js';
import { getMatchedJobs, getMatchedWorkers } from '../services/matching.js';

const PAGE_SIZE = 20;

function recordId(record) {
  return record?._id ?? record?.id;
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

function MatchReasons({ reasons = [], t }) {
  if (!reasons.length) return null;
  const reasonKeys = {
    occupation_match: 'scoreReasonOccupation',
    skills_match: 'scoreReasonSkills',
    location_match: 'scoreReasonLocation',
    experience_match: 'scoreReasonExperience',
    availability_match: 'scoreReasonAvailability',
  };
  return (
    <ul className="flex flex-wrap gap-2 p-0" aria-label={t('matching.matchReasons', 'Why this matches')}>
      {reasons.map((reason) => {
        const key = reasonKeys[reason];
        return (
          <li className="list-none rounded-full bg-[#eef7f0] px-3 py-1 text-xs font-semibold text-[#246340]" key={reason}>
            {key ? t(`matching.${key}`, reason) : reason}
          </li>
        );
      })}
    </ul>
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
        setJobs(response.data);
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

  return (
    <main className="dashboard-page">
      <MatchingHeader currentPath="/jobs/recommended" />
      <section className="profile-content job-content">
        <Link className="profile-back-link" to="/jobs">
          <ArrowLeft size={15} /> {t('matching.returnToJobs', 'Back to jobs')}
        </Link>
        <div className="job-page-title">
          <div>
            <p className="form-eyebrow">{t('jobs.localOpportunities', 'Local opportunities')}</p>
            <h1>{t('matching.recommendations', 'Recommended jobs')}</h1>
            <p className="dashboard-description">{t('matching.recommendationsDescription', 'Open jobs ranked by how well they match your profile.')}</p>
          </div>
          <Link className="profile-secondary-button" to="/jobs/discover">{t('jobs.discoverJobs', 'Discover jobs')}</Link>
        </div>
        {status === 'loading' && <p role="status">{t('matching.loadingRecommendations', 'Loading recommendations…')}</p>}
        {status === 'error' && (
          <div className="job-state-card" role="alert">
            <p>{error}</p>
            <button className="profile-secondary-button" type="button" onClick={() => {
              setStatus('loading');
              setReloadKey((key) => key + 1);
            }}>
              {t('common.retry', 'Try again')}
            </button>
          </div>
        )}
        {status === 'ready' && jobs.length === 0 && (
          <div className="job-state-card"><p>{t('matching.noRecommendations', 'No job recommendations yet. Complete your worker profile and check back.')}</p></div>
        )}
        {status === 'ready' && jobs.length > 0 && (
          <>
            <div className="job-list-grid">
              {jobs.map((job) => (
                <Link className="job-card" key={recordId(job)} to={`/jobs/${recordId(job)}`}>
                  <div className="job-card-heading">
                    <div><p className="form-eyebrow">{job.occupation}</p><h2>{job.title}</h2></div>
                    <span className="job-pricing-badge">
                      {t('matching.matchScore', '{{score}}% match').replace('{{score}}', String(job.match?.score ?? 0))}
                    </span>
                  </div>
                  <p className="job-card-description">{job.description}</p>
                  <div className="job-card-meta">
                    <span><MapPin size={15} />{[job.workLocation?.area, job.workLocation?.city].filter(Boolean).join(', ') || t('states.locationUnavailable', 'Location not specified')}</span>
                    <span>{job.vacanciesTotal - (job.vacanciesFilled ?? 0)} {t('jobs.vacanciesUnit', 'vacancies')}</span>
                  </div>
                  <MatchReasons reasons={job.match?.reasons} t={t} />
                  <span className="job-card-link">{t('common.viewDetails', 'View details')} <ArrowRight size={15} /></span>
                </Link>
              ))}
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
        setWorkers(response.data);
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

  return (
    <main className="dashboard-page">
      <MatchingHeader currentPath={`/employer/jobs/${jobId}/matches`}>
        {t('matching.matchedWorkers', 'Recommended workers')}
      </MatchingHeader>
      <section className="profile-content job-content">
        <Link className="profile-back-link" to="/employer/jobs">
          <ArrowLeft size={15} /> {t('navigation.myJobs', 'My posted jobs')}
        </Link>
        <div className="job-page-title">
          <div>
            <p className="form-eyebrow">{t('matching.matchedWorkers', 'Recommended workers')}</p>
            <h1>{job?.title ?? t('jobs.title', 'Jobs')}</h1>
            <p className="dashboard-description">{t('matching.matchedWorkersDescription', 'Active worker profiles ranked for this job.')}</p>
          </div>
        </div>
        {status === 'loading' && <p role="status">{t('matching.loadingWorkers', 'Finding matching workers…')}</p>}
        {status === 'error' && (
          <div className="job-state-card" role="alert">
            <p>{error}</p>
            <button className="profile-secondary-button" type="button" onClick={() => {
              setStatus('loading');
              setReloadKey((key) => key + 1);
            }}>
              {t('common.retry', 'Try again')}
            </button>
          </div>
        )}
        {status === 'ready' && workers.length === 0 && (
          <div className="job-state-card"><p>{t('matching.noMatchedWorkers', 'No matching workers found for this job.')}</p></div>
        )}
        {status === 'ready' && workers.length > 0 && (
          <>
            <div className="job-list-grid">
              {workers.map((worker) => (
                <Link className="worker-card-link" key={recordId(worker)} to={`/discovery/${recordId(worker)}`}>
                  <article className="worker-card">
                    <div className="job-card-heading">
                      <div><p className="form-eyebrow">{worker.occupation}</p><h2>{t('roles.worker', 'Worker')}</h2></div>
                      <span className="job-pricing-badge">
                        {t('matching.matchScore', '{{score}}% match').replace('{{score}}', String(worker.match?.score ?? 0))}
                      </span>
                    </div>
                    <p className="experience"><UserRound size={15} /> {worker.experienceYears ?? 0} {t('common.years', 'years')}</p>
                    <p className="location"><MapPin size={15} />{[worker.location?.area, worker.location?.city].filter(Boolean).join(', ') || t('states.locationUnavailable', 'Location not specified')}</p>
                    {worker.skills?.length > 0 && <p className="skills">{worker.skills.join(', ')}</p>}
                    <MatchReasons reasons={worker.match?.reasons} t={t} />
                    <span className="job-card-link">{t('matching.viewWorker', 'View worker profile')} <ArrowRight size={15} /></span>
                  </article>
                </Link>
              ))}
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
      </section>
    </main>
  );
}
