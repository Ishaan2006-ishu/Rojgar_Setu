import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  Clock3,
  MapPin,
  Plus,
  UsersRound,
} from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { getApiErrorMessage } from '../api/auth.js';
import { getDiscoverableJob } from '../api/discovery.js';
import { RequirementForm } from '../components/RequirementForm.jsx';
import { useAuth } from '../auth/useAuth.js';
import { useLanguage } from '../i18n/useLanguage.js';
import { applicationsApi } from '../services/applications.js';
import { jobsApi } from '../services/jobs.js';

const pricingLabels = {
  fixed: 'Fixed',
  open_to_offers: 'Open to offers',
  negotiable: 'Negotiable',
};

function requirementId(requirement) {
  return requirement._id ?? requirement.id;
}

function formatCompensation(pricing = {}, t, language) {
  if (pricing.method === 'open_to_offers') return t('jobs.openToOffers', 'Open to offers');
  if (pricing.amount == null) {
    const key = pricing.method === 'fixed' ? 'jobs.fixed' : 'jobs.negotiable';
    return t(key, pricingLabels[pricing.method] ?? t('jobs.compensationToDiscuss', 'Compensation to discuss'));
  }
  const amount = new Intl.NumberFormat(language === 'hi' ? 'hi-IN' : 'en-IN', {
    style: 'currency',
    currency: pricing.currency || 'INR',
    maximumFractionDigits: 2,
  }).format(pricing.amount);
  const unit = pricing.unit?.replace('per_', ' / ') ?? '';
  return `${amount}${unit}`;
}

function formatDate(value, t, language) {
  if (!value) return t('common.dateToBeConfirmed', 'Date to be confirmed');
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? t('common.dateToBeConfirmed', 'Date to be confirmed')
    : new Intl.DateTimeFormat(language === 'hi' ? 'hi-IN' : 'en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function locationText(location = {}, t) {
  return [location.area, location.city].filter(Boolean).join(', ') || t('states.locationUnavailable', 'Location not specified');
}

function JobHeader() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const hasEmployerAccess = user?.capabilities?.includes('employer') ?? false;

  return (
    <header className="dashboard-header">
      <Link className="brand dashboard-brand" to="/dashboard">
        <span className="brand-mark"><BriefcaseBusiness size={20} strokeWidth={2.2} /></span>
        <span className="brand-name">Rojgar Setu</span>
      </Link>
      <nav className="job-nav" aria-label={t('navigation.jobs', 'Job navigation')}>
        <Link to="/jobs">{t('navigation.jobs', 'Browse jobs')}</Link>
        {hasEmployerAccess && <Link to="/jobs/new">{t('navigation.postJob', 'Post a job')}</Link>}
        {hasEmployerAccess && <Link to="/employer/jobs">{t('navigation.myJobs', 'My posted jobs')}</Link>}
      </nav>
    </header>
  );
}

function JobPageShell({ children }) {
  return (
    <main className="dashboard-page">
      <JobHeader />
      <section className="profile-content job-content">{children}</section>
    </main>
  );
}

function PricingBadge({ method }) {
  const { t } = useLanguage();
  const methodKey = method === 'open_to_offers' ? 'openToOffers' : method;
  return <span className={`job-pricing-badge pricing-${method}`}>{t(`jobs.${methodKey}`, 'Compensation')}</span>;
}

function JobCard({ requirement }) {
  const { language, t } = useLanguage();
  const id = requirementId(requirement);
  return (
    <Link className="job-card" to={`/jobs/${id}`}>
      <div className="job-card-heading">
        <div>
          <p className="form-eyebrow">{requirement.occupation}</p>
          <h2>{requirement.title}</h2>
        </div>
        <PricingBadge method={requirement.pricing?.method} />
      </div>
      <p className="job-card-description">{requirement.description || t('jobs.viewOpportunity', 'View this opportunity for more details.')}</p>
      <div className="job-card-meta">
        <span><MapPin size={15} />{locationText(requirement.workLocation, t)}</span>
        <span><UsersRound size={15} />{requirement.vacanciesTotal} {t('jobs.vacanciesUnit', 'vacancies')}</span>
        <span>{formatCompensation(requirement.pricing, t, language)}</span>
      </div>
      <span className="job-card-link">{t('common.viewDetails', 'View details')} <ArrowRight size={15} /></span>
    </Link>
  );
}

export function JobListingPage() {
  const { t } = useLanguage();
  const { token, user } = useAuth();
  const hasEmployerAccess = user?.capabilities?.includes('employer') ?? false;
  const [requirements, setRequirements] = useState([]);
  const [occupation, setOccupation] = useState('');
  const [pricingMethod, setPricingMethod] = useState('');
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    jobsApi.listAvailable(token, {
      page: 1,
      limit: 50,
      ...(occupation.trim() && { occupation: occupation.trim() }),
      ...(pricingMethod && { pricingMethod }),
    })
      .then((result) => {
        if (!Array.isArray(result?.data)) {
          throw new Error(t('states.incompleteList', 'The list response was incomplete. Please try again.'));
        }
        if (active) {
          setRequirements(result.data);
          setError('');
          setStatus('ready');
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message === t('states.incompleteList', 'The list response was incomplete. Please try again.')
            ? requestError.message
            : getApiErrorMessage(requestError));
          setStatus('error');
        }
      });
    return () => { active = false; };
  }, [occupation, pricingMethod, reloadKey, t, token]);

  return (
    <JobPageShell>
      <Link className="profile-back-link" to="/dashboard"><ArrowLeft size={15} /> {t('navigation.dashboard', 'Dashboard')}</Link>
      <div className="job-page-title">
        <div>
          <p className="form-eyebrow">{t('jobs.localOpportunities', 'Local opportunities')}</p>
          <h1>{t('jobs.browse', 'Browse jobs')}</h1>
          <p className="dashboard-description">{t('jobs.findWorkDescription', 'Find work that matches your skills and schedule.')}</p>
        </div>
        {hasEmployerAccess && (
          <Link className="profile-secondary-button" to="/jobs/new">
            <Plus size={16} /> {t('navigation.postJob', 'Post a job')}
          </Link>
        )}
      </div>
      <form className="job-filters" onSubmit={(event) => event.preventDefault()}>
        <label className="profile-field" htmlFor="filter-occupation">
          <span>{t('jobs.occupation', 'Occupation')}</span>
          <input id="filter-occupation" value={occupation} onChange={(event) => setOccupation(event.target.value)} placeholder={t('jobs.filterOccupation', 'Filter by occupation')} />
        </label>
        <label className="profile-field" htmlFor="filter-pricing">
          <span>{t('jobs.pricing', 'Pricing')}</span>
          <select id="filter-pricing" value={pricingMethod} onChange={(event) => setPricingMethod(event.target.value)}>
            <option value="">{t('jobs.allPricingTypes', 'All pricing types')}</option>
            {Object.entries(pricingLabels).map(([method]) => <option key={method} value={method}>{t(`jobs.${method === 'open_to_offers' ? 'openToOffers' : method}`, pricingLabels[method])}</option>)}
          </select>
        </label>
      </form>
      {status === 'loading' && (
        <div className="job-list-grid" role="status" aria-label={t('jobs.loadingJobs', 'Loading jobs')}>
          {Array.from({ length: 3 }, (_, index) => <div className="job-skeleton" key={index}><span /><span /><span /></div>)}
        </div>
      )}
      {status === 'error' && (
        <div className="job-state-card" role="alert">
          <h2>{t('jobs.loadErrorTitle', 'Jobs could not be loaded')}</h2>
          <p>{error}</p>
          <button className="profile-secondary-button" type="button" onClick={() => setReloadKey((key) => key + 1)}>{t('common.retry', 'Try again')}</button>
        </div>
      )}
      {status === 'ready' && requirements.length === 0 && (
        <div className="job-state-card">
          <h2>{t('jobs.noMatchingJobs', 'No matching jobs yet')}</h2>
          <p>{t('jobs.changeFilters', 'Try changing your filters or check back later.')}</p>
        </div>
      )}
      {status === 'ready' && requirements.length > 0 && (
        <div className="job-list-grid">{requirements.map((requirement) => <JobCard key={requirementId(requirement)} requirement={requirement} />)}</div>
      )}
    </JobPageShell>
  );
}

export function JobPostingPage() {
  const { t } = useLanguage();
  const { token, user } = useAuth();
  const navigate = useNavigate();
  const hasEmployerAccess = user?.capabilities?.includes('employer') ?? false;

  async function createRequirement(payload) {
    const requirement = await jobsApi.create(token, payload);
    navigate(`/jobs/${requirementId(requirement)}`);
  }

  if (!hasEmployerAccess) {
    return (
      <JobPageShell>
        <div className="job-state-card" role="alert">
          <h1>{t('jobs.employerAccessRequired', 'Employer access required')}</h1>
          <p>{t('jobs.employerProfileToPost', 'You need an employer profile to post a job.')}</p>
          <Link className="profile-secondary-button" to="/profiles/employer">{t('jobs.setUpEmployerProfile', 'Set up employer profile')}</Link>
        </div>
      </JobPageShell>
    );
  }

  return (
    <JobPageShell>
      <Link className="profile-back-link" to="/dashboard"><ArrowLeft size={15} /> {t('navigation.dashboard', 'Dashboard')}</Link>
      <div className="job-page-title">
        <div>
          <p className="form-eyebrow">{t('jobs.forEmployers', 'For employers')}</p>
          <h1>{t('jobs.post', 'Post a job')}</h1>
          <p className="dashboard-description">{t('jobs.postDescription', 'Share the work details and connect with local workers.')}</p>
        </div>
      </div>
      <div className="profile-card job-form-card">
        <RequirementForm onSave={createRequirement} />
      </div>
    </JobPageShell>
  );
}

export function JobDetailsPage() {
  const { language, t } = useLanguage();
  const { token, user } = useAuth();
  const location = useLocation();
  const { id } = useParams();
  const hasWorkerAccess = user?.capabilities?.includes('worker') ?? false;
  const [requirement, setRequirement] = useState(null);
  const [status, setStatus] = useState('loading');
  const [loadedId, setLoadedId] = useState(null);
  const [error, setError] = useState('');
  const [applyDraft, setApplyDraft] = useState({ requirementId: null, message: '', offerAmount: '' });
  const [applyState, setApplyState] = useState(null);
  const [detailsReloadKey, setDetailsReloadKey] = useState(0);
  const applicationInProgressRef = useRef(false);

  useEffect(() => {
    let active = true;
    const getDetails = location.state?.source === 'job-discovery' && hasWorkerAccess
      ? getDiscoverableJob(token, id)
      : jobsApi.getById(token, id);
    getDetails
      .then((result) => {
        if (!result || typeof result !== 'object' || Array.isArray(result)) {
          throw new Error(t('states.incompleteList', 'The list response was incomplete. Please try again.'));
        }
        if (active) {
          setRequirement(result);
          setLoadedId(id);
          setStatus('ready');
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message === t('states.incompleteList', 'The list response was incomplete. Please try again.')
            ? requestError.message
            : getApiErrorMessage(requestError));
          setLoadedId(id);
          setStatus('error');
        }
      });
    return () => { active = false; };
  }, [detailsReloadKey, hasWorkerAccess, id, location.state, t, token]);

  if (status === 'loading' || loadedId !== id) {
    return <JobPageShell><div className="job-skeleton" role="status" aria-label={t('states.loadingJobDetails', 'Loading job details')}><span /><span /><span /></div></JobPageShell>;
  }
  if (status === 'error') {
    return (
      <JobPageShell>
        <div className="job-state-card" role="alert">
          <h1>{t('jobs.jobDetailsUnavailable', 'Job details unavailable')}</h1>
          <p>{error}</p>
          <div className="flex flex-wrap gap-2">
            <button
              className="profile-secondary-button"
              type="button"
              onClick={() => {
                setError('');
                setStatus('loading');
                setDetailsReloadKey((key) => key + 1);
              }}
            >
              {t('common.retry', 'Try again')}
            </button>
            <Link className="profile-secondary-button" to="/jobs">{t('navigation.jobs', 'Browse jobs')}</Link>
          </div>
        </div>
      </JobPageShell>
    );
  }

  const employer = requirement.employer;
  const employerName = typeof employer === 'object'
    ? employer.displayName ?? employer.name ?? employer.email
    : null;
  const closed = requirement.status !== 'open';
  const requirementKey = requirementId(requirement);
  const currentApplyDraft = applyDraft.requirementId === requirementKey
    ? applyDraft
    : { requirementId: requirementKey, message: '', offerAmount: '' };
  const currentApplyState = applyState?.requirementId === requirementKey ? applyState : null;
  const isApplying = currentApplyState?.status === 'loading';
  const hasApplied = currentApplyState?.status === 'applied';

  async function submitApplication(event) {
    event.preventDefault();
    if (
      applicationInProgressRef.current
      || !hasWorkerAccess
      || closed
      || hasApplied
      || isApplying
    ) return;

    const payload = {};
    const message = currentApplyDraft.message.trim();
    if (message) payload.message = message;
    if (requirement.pricing?.method === 'open_to_offers') {
      const amount = Number(currentApplyDraft.offerAmount);
      if (
        !currentApplyDraft.offerAmount
        || !Number.isFinite(amount)
        || amount <= 0
        || amount > 10_000_000
      ) {
        setApplyState({
          requirementId: requirementKey,
          status: 'error',
          error: t('validation.applicationOffer', 'Enter an offer amount greater than 0 and no more than 10000000.'),
        });
        return;
      }
      payload.offer = { amount };
    }

    applicationInProgressRef.current = true;
    setApplyState({ requirementId: requirementKey, status: 'loading' });
    try {
      await applicationsApi.apply(token, requirementKey, payload);
      setApplyState({
        requirementId: requirementKey,
        status: 'applied',
        message: t('jobs.applicationSubmitted', 'Your application has been submitted.'),
      });
    } catch (requestError) {
      const messageFromApi = getApiErrorMessage(requestError);
      if (messageFromApi === 'You have already applied to this requirement') {
        setApplyState({
          requirementId: requirementKey,
          status: 'applied',
          message: t('jobs.applicationAlreadySubmitted', messageFromApi),
        });
      } else {
        setApplyState({
          requirementId: requirementKey,
          status: 'error',
          error: messageFromApi,
        });
      }
    } finally {
      applicationInProgressRef.current = false;
    }
  }

  return (
    <JobPageShell>
      <Link className="profile-back-link" to="/jobs"><ArrowLeft size={15} /> {t('navigation.jobs', 'Browse jobs')}</Link>
      <article className="profile-card job-details-card">
        <div className="job-detail-heading">
          <div>
            <p className="form-eyebrow">{requirement.occupation}</p>
            <h1>{requirement.title}</h1>
            <p className="job-detail-location"><MapPin size={16} />{locationText(requirement.workLocation, t)}</p>
          </div>
          <div className="job-detail-badges">
            <PricingBadge method={requirement.pricing?.method} />
            <span className={`job-status-badge status-${requirement.status}`}>
              {t(`status.${String(requirement.status).toLowerCase()}`, requirement.status)}
            </span>
          </div>
        </div>
        <section className="job-detail-section">
          <h2>{t('jobs.aboutThisWork', 'About this work')}</h2>
          <p className="job-description">{requirement.description || t('jobs.noDescription', 'No description provided.')}</p>
          {requirement.requiredSkills?.length > 0 && (
            <div className="job-skills">
              <h3>{t('jobs.requiredSkillsHeading', 'Required skills')}</h3>
              <ul>{requirement.requiredSkills.map((skill) => <li key={skill}>{skill}</li>)}</ul>
            </div>
          )}
        </section>
        <div className="job-detail-facts">
          <div><CalendarDays size={18} /><span><b>{t('jobs.workStarts', 'Work starts')}</b>{formatDate(requirement.schedule?.startAt, t, language)}</span></div>
          <div><Clock3 size={18} /><span><b>{t('hirings.duration', 'Duration')}</b>{requirement.schedule?.durationHours ? `${requirement.schedule.durationHours} ${t('common.hours', 'hours')}` : t('common.notSpecified', 'Not specified')}</span></div>
          <div><UsersRound size={18} /><span><b>{t('jobs.vacancies', 'Vacancies')}</b>{requirement.vacanciesTotal} {t('jobs.total', 'total')} · {requirement.vacanciesFilled ?? 0} {t('jobs.filled', 'filled')}</span></div>
          <div><MapPin size={18} /><span><b>{t('jobs.workAddress', 'Work address')}</b>{[requirement.workLocation?.address, locationText(requirement.workLocation, t)].filter(Boolean).join(' · ')}</span></div>
        </div>
        <section className="job-detail-section job-employer-info">
          <h2>{t('jobs.employer', 'Employer')}</h2>
          <p>{employerName || t('jobs.employerDetailsUnavailable', 'Employer profile details are not available.')}</p>
        </section>
        <section className="job-detail-section job-compensation">
          <h2>{t('jobs.compensation', 'Compensation')}</h2>
          <p>{formatCompensation(requirement.pricing, t, language)}</p>
          <PricingBadge method={requirement.pricing?.method} />
        </section>
        <div className="job-apply-area">
          {closed && <p className="job-apply-message" role="status">{t('jobs.thisJobClosed', 'This job is closed and is no longer accepting applications.')}</p>}
          {!closed && !hasWorkerAccess && (
            <div className="job-apply-message" role="status">
              <p>{t('jobs.workerAccessToApply', 'Worker access is required to apply for this job.')}</p>
              <Link to="/profiles/worker">{t('jobs.setUpWorkerProfile', 'Set up worker profile')}</Link>
            </div>
          )}
          {!closed && hasWorkerAccess && hasApplied && (
            <div className="job-apply-message" role="status">
              <p>{currentApplyState.message}</p>
              <Link to="/applications">{t('jobs.viewMyApplications', 'View my applications')}</Link>
            </div>
          )}
          {!closed && hasWorkerAccess && !hasApplied && (
            <form className="job-application-form" onSubmit={submitApplication} aria-busy={isApplying}>
              {requirement.pricing?.method === 'open_to_offers' && (
                <label className="profile-field" htmlFor="application-offer">
                  <span>{t('jobs.offerAmount', 'Your offer amount')}</span>
                  <input
                    id="application-offer"
                    type="number"
                    min="0.01"
                    max="10000000"
                    step="0.01"
                    required
                    value={currentApplyDraft.offerAmount}
                    disabled={isApplying}
                    onChange={(event) => setApplyDraft({
                      ...currentApplyDraft,
                      offerAmount: event.target.value,
                    })}
                  />
                </label>
              )}
              <label className="profile-field" htmlFor="application-message">
                <span>{t('jobs.coverNote', 'Cover note')} ({t('common.optional', 'optional')})</span>
                <textarea
                  id="application-message"
                  maxLength={1000}
                  rows={4}
                  value={currentApplyDraft.message}
                  disabled={isApplying}
                  onChange={(event) => setApplyDraft({
                    ...currentApplyDraft,
                    message: event.target.value,
                  })}
                />
              </label>
              {currentApplyState?.status === 'error' && (
                <p className="form-alert" role="alert">{currentApplyState.error}</p>
              )}
              <button className="submit-button" type="submit" disabled={isApplying}>
                {isApplying ? t('jobs.applying', 'Submitting application…') : t('jobs.apply', 'Apply')}
              </button>
            </form>
          )}
        </div>
      </article>
    </JobPageShell>
  );
}

export function EmployerJobsPage() {
  const { language, t } = useLanguage();
  const { token, user } = useAuth();
  const hasEmployerAccess = user?.capabilities?.includes('employer') ?? false;
  const [requirements, setRequirements] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [actionError, setActionError] = useState('');

  const loadJobs = useCallback(async () => {
    try {
      const result = await jobsApi.listMine(token, { page: 1, limit: 50 });
      if (!Array.isArray(result?.data)) {
        throw new Error(t('states.incompleteList', 'The list response was incomplete. Please try again.'));
      }
      setRequirements(result.data);
      setError('');
      setStatus('ready');
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
      setStatus('error');
    }
  }, [t, token]);

  useEffect(() => {
    if (!hasEmployerAccess) return undefined;

    let active = true;
    jobsApi.listMine(token, { page: 1, limit: 50 })
      .then((result) => {
        if (!Array.isArray(result?.data)) {
          throw new Error(t('states.incompleteList', 'The list response was incomplete. Please try again.'));
        }
        if (active) {
          setRequirements(result.data);
          setError('');
          setStatus('ready');
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message === t('states.incompleteList', 'The list response was incomplete. Please try again.')
            ? requestError.message
            : getApiErrorMessage(requestError));
          setStatus('error');
        }
      });
    return () => { active = false; };
  }, [hasEmployerAccess, t, token]);

  async function saveUpdate(id, payload) {
    const updated = await jobsApi.update(token, id, payload);
    setRequirements((current) => current.map((item) => requirementId(item) === id ? updated : item));
    setEditingId(null);
  }

  async function closeJob(requirement) {
    if (!window.confirm(
      t('jobs.closeJobConfirm', 'Close "{{title}}"? Workers will no longer see it in the job listings.')
        .replace('{{title}}', requirement.title),
    )) return;
    setActionError('');
    try {
      const closed = await jobsApi.close(token, requirementId(requirement));
      setRequirements((current) => current.map((item) => requirementId(item) === requirementId(requirement) ? closed : item));
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError));
    }
  }

  if (!hasEmployerAccess) {
    return (
      <JobPageShell>
        <div className="job-state-card" role="alert">
          <h1>{t('jobs.employerAccessRequired', 'Employer access required')}</h1>
          <p>{t('jobs.employerProfileToManage', 'You need an employer profile to manage posted jobs.')}</p>
          <Link className="profile-secondary-button" to="/profiles/employer">{t('jobs.setUpEmployerProfile', 'Set up employer profile')}</Link>
        </div>
      </JobPageShell>
    );
  }

  return (
    <JobPageShell>
      <Link className="profile-back-link" to="/dashboard"><ArrowLeft size={15} /> {t('navigation.dashboard', 'Dashboard')}</Link>
      <div className="job-page-title">
        <div>
          <p className="form-eyebrow">{t('jobs.forEmployers', 'For employers')}</p>
          <h1>{t('navigation.myJobs', 'My posted jobs')}</h1>
          <p className="dashboard-description">{t('jobs.manageJobs', 'Manage your job requirements and their status.')}</p>
        </div>
        <Link className="profile-secondary-button" to="/jobs/new"><Plus size={16} /> {t('navigation.postJob', 'Post a job')}</Link>
      </div>
      {actionError && <div className="form-alert" role="alert">{actionError}</div>}
      {status === 'loading' && <div className="job-skeleton" role="status" aria-label={t('jobs.loadingYourJobs', 'Loading your jobs')}><span /><span /><span /></div>}
      {status === 'error' && <div className="job-state-card" role="alert"><h2>{t('jobs.yourJobsCouldNotLoad', 'Your jobs could not be loaded')}</h2><p>{error}</p><button className="profile-secondary-button" type="button" onClick={() => { setStatus('loading'); loadJobs(); }}>{t('common.retry', 'Try again')}</button></div>}
      {status === 'ready' && requirements.length === 0 && <div className="job-state-card"><h2>{t('jobs.noJobsPosted', 'No jobs posted yet')}</h2><p>{t('jobs.postRequirementPrompt', 'Post a requirement to start connecting with workers.')}</p><Link className="profile-secondary-button" to="/jobs/new"><Plus size={16} /> {t('navigation.postJob', 'Post a job')}</Link></div>}
      {status === 'ready' && requirements.length > 0 && (
        <div className="employer-job-list">
          {requirements.map((requirement) => {
            const id = requirementId(requirement);
            return (
              <article className="profile-card employer-job-card" key={id}>
                <div className="employer-job-heading">
                  <div><p className="form-eyebrow">{requirement.occupation}</p><h2>{requirement.title}</h2></div>
                  <span className={`job-status-badge status-${requirement.status}`}>
                    {t(`status.${String(requirement.status).toLowerCase()}`, requirement.status)}
                  </span>
                </div>
                <p className="job-card-description">{locationText(requirement.workLocation, t)} · {formatCompensation(requirement.pricing, t, language)} · {requirement.vacanciesTotal} {t('jobs.vacanciesUnit', 'vacancies')}</p>
                <div className="employer-job-actions">
                  <Link className="profile-secondary-button" to={`/jobs/${id}`}>{t('common.viewDetails', 'View details')} <ArrowRight size={15} /></Link>
                  {requirement.status === 'open' && (
                    <>
                      <Link className="profile-secondary-button" to={`/employer/jobs/${id}/matches`}>
                        <UsersRound size={15} /> {t('matching.findWorkers', 'Find recommended workers')}
                      </Link>
                      <button className="profile-secondary-button" type="button" onClick={() => setEditingId(editingId === id ? null : id)}>{editingId === id ? t('jobs.cancelEdit', 'Cancel edit') : t('jobs.editRequirement', 'Edit requirement')}</button>
                      <button className="job-close-button" type="button" onClick={() => closeJob(requirement)}>{t('jobs.closeJob', 'Close job')}</button>
                    </>
                  )}
                </div>
                {editingId === id && requirement.status === 'open' && (
                  <div className="job-edit-form"><h3>{t('jobs.editTitle', 'Edit requirement')}</h3><RequirementForm requirement={requirement} onSave={(payload) => saveUpdate(id, payload)} onCancel={() => setEditingId(null)} /></div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </JobPageShell>
  );
}
