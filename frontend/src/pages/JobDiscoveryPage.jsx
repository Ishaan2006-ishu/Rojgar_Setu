import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, BriefcaseBusiness, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getApiErrorMessage } from '../api/auth.js';
import { searchJobs } from '../api/discovery.js';
import { useAuth } from '../auth/useAuth.js';
import { useLanguage } from '../i18n/useLanguage.js';

const PAGE_SIZE = 20;
const EMPTY_FILTERS = { keyword: '', occupation: '', location: '' };

function jobId(job) {
  return job?._id ?? job?.id;
}

function JobDiscoveryHeader() {
  const { t } = useLanguage();
  return (
    <header className="dashboard-header">
      <Link className="brand dashboard-brand" to="/dashboard">
        <span className="brand-mark"><BriefcaseBusiness size={20} /></span>
        <span className="brand-name">Rojgar Setu</span>
      </Link>
      <nav className="job-nav" aria-label={t('navigation.jobNavigation', 'Job navigation')}>
        <Link to="/jobs">{t('navigation.jobs', 'Browse jobs')}</Link>
        <Link aria-current="page" to="/jobs/discover">{t('jobs.discoverJobs', 'Discover jobs')}</Link>
      </nav>
    </header>
  );
}

export default function JobDiscoveryPage() {
  const { t } = useLanguage();
  const { token } = useAuth();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [query, setQuery] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [jobs, setJobs] = useState([]);
  const [totalPages, setTotalPages] = useState(0);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    const params = Object.fromEntries(
      Object.entries(query)
        .map(([key, value]) => [key, value.trim()])
        .filter(([, value]) => value),
    );

    searchJobs(token, { ...params, page, limit: PAGE_SIZE })
      .then((response) => {
        if (!active) return;
        if (!Array.isArray(response?.data) || !Number.isInteger(response?.meta?.totalPages)) {
          throw new Error(t('states.incompleteList', 'The list response was incomplete. Please try again.'));
        }
        setJobs(response.data);
        setTotalPages(response.meta.totalPages);
        setStatus('ready');
      })
      .catch((requestError) => {
        if (!active) return;
        setError(requestError.message === t('states.incompleteList', 'The list response was incomplete. Please try again.')
          ? requestError.message
          : getApiErrorMessage(requestError));
        setJobs([]);
        setTotalPages(0);
        setStatus('error');
      });

    return () => { active = false; };
  }, [page, query, reloadKey, t, token]);

  function updateFilter(event) {
    const { name, value } = event.target;
    setFilters((current) => ({ ...current, [name]: value }));
  }

  function search(event) {
    event.preventDefault();
    setStatus('loading');
    setError('');
    setPage(1);
    setQuery({ ...filters });
    setReloadKey((key) => key + 1);
  }

  return (
    <main className="dashboard-page">
      <JobDiscoveryHeader />
      <section className="profile-content job-content">
        <Link className="profile-back-link" to="/dashboard">
          <ArrowLeft size={15} /> {t('navigation.dashboard', 'Dashboard')}
        </Link>
        <div className="job-page-title">
          <div>
            <p className="form-eyebrow">{t('jobs.localOpportunities', 'Local opportunities')}</p>
            <h1>{t('jobs.discoverJobsTitle', 'Discover work opportunities')}</h1>
            <p className="dashboard-description">
              {t('jobs.discoverJobsDescription', 'Search open requirements by occupation, location, or keywords.')}
            </p>
          </div>
        </div>
        <form className="job-filters" onSubmit={search}>
          <label className="profile-field" htmlFor="discover-keyword">
            <span>{t('jobs.keyword', 'Keywords')}</span>
            <input
              id="discover-keyword"
              name="keyword"
              value={filters.keyword}
              onChange={updateFilter}
              placeholder={t('jobs.keywordPlaceholder', 'e.g. painting, farm work')}
            />
          </label>
          <label className="profile-field" htmlFor="discover-occupation">
            <span>{t('jobs.occupation', 'Occupation')}</span>
            <input
              id="discover-occupation"
              name="occupation"
              value={filters.occupation}
              onChange={updateFilter}
              placeholder={t('jobs.filterOccupation', 'Filter by occupation')}
            />
          </label>
          <label className="profile-field" htmlFor="discover-location">
            <span>{t('jobs.workLocation', 'Work location')}</span>
            <input
              id="discover-location"
              name="location"
              value={filters.location}
              onChange={updateFilter}
              placeholder={t('jobs.locationPlaceholder', 'City or area')}
            />
          </label>
          <button className="submit-button" type="submit" disabled={status === 'loading'}>
            {t('jobs.searchJobs', 'Search jobs')}
          </button>
        </form>

        {status === 'loading' && (
          <p className="discovery-status" role="status">
            {t('jobs.loadingDiscoveredJobs', 'Searching work opportunities…')}
          </p>
        )}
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
          <div className="job-state-card">
            <h2>{t('jobs.noDiscoveredJobs', 'No work opportunities match your search.')}</h2>
          </div>
        )}
        {status === 'ready' && jobs.length > 0 && (
          <>
            <div className="job-list-grid">
              {jobs.map((job) => (
                <Link
                  className="job-card"
                  key={jobId(job)}
                  to={`/jobs/${jobId(job)}`}
                  state={{ source: 'job-discovery' }}
                >
                  <div className="job-card-heading">
                    <div>
                      <p className="form-eyebrow">{job.occupation}</p>
                      <h2>{job.title}</h2>
                    </div>
                  </div>
                  <p className="job-card-description">
                    {job.description || t('jobs.viewOpportunity', 'View this opportunity for more details.')}
                  </p>
                  <div className="job-card-meta">
                    <span><MapPin size={15} />{[job.workLocation?.area, job.workLocation?.city].filter(Boolean).join(', ') || t('states.locationUnavailable', 'Location not specified')}</span>
                    <span>{job.vacanciesTotal - (job.vacanciesFilled ?? 0)} {t('jobs.vacanciesUnit', 'vacancies')}</span>
                  </div>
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
