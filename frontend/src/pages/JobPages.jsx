import { useCallback, useEffect, useState } from 'react';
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
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getApiErrorMessage } from '../api/auth.js';
import { RequirementForm } from '../components/RequirementForm.jsx';
import { useAuth } from '../auth/useAuth.js';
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

function formatCompensation(pricing = {}) {
  if (pricing.method === 'open_to_offers') return 'Open to offers';
  if (pricing.amount == null) return pricingLabels[pricing.method] ?? 'Compensation to discuss';
  const amount = new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: pricing.currency || 'INR',
    maximumFractionDigits: 2,
  }).format(pricing.amount);
  const unit = pricing.unit?.replace('per_', ' / ') ?? '';
  return `${amount}${unit}`;
}

function formatDate(value) {
  if (!value) return 'Date to be confirmed';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date to be confirmed'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function locationText(location = {}) {
  return [location.area, location.city].filter(Boolean).join(', ') || 'Location not specified';
}

function JobHeader() {
  const { user } = useAuth();
  const hasEmployerAccess = user?.capabilities?.includes('employer') ?? false;

  return (
    <header className="dashboard-header">
      <Link className="brand dashboard-brand" to="/dashboard">
        <span className="brand-mark"><BriefcaseBusiness size={20} strokeWidth={2.2} /></span>
        <span className="brand-name">Rojgar Setu</span>
      </Link>
      <nav className="job-nav" aria-label="Job navigation">
        <Link to="/jobs">Browse jobs</Link>
        {hasEmployerAccess && <Link to="/jobs/new">Post a job</Link>}
        {hasEmployerAccess && <Link to="/employer/jobs">My posted jobs</Link>}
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
  return <span className={`job-pricing-badge pricing-${method}`}>{pricingLabels[method] ?? 'Compensation'}</span>;
}

function JobCard({ requirement }) {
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
      <p className="job-card-description">{requirement.description || 'View this opportunity for more details.'}</p>
      <div className="job-card-meta">
        <span><MapPin size={15} />{locationText(requirement.workLocation)}</span>
        <span><UsersRound size={15} />{requirement.vacanciesTotal} vacancies</span>
        <span>{formatCompensation(requirement.pricing)}</span>
      </div>
      <span className="job-card-link">View details <ArrowRight size={15} /></span>
    </Link>
  );
}

export function JobListingPage() {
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
        if (active) {
          setRequirements(result.data ?? []);
          setError('');
          setStatus('ready');
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(getApiErrorMessage(requestError));
          setStatus('error');
        }
      });
    return () => { active = false; };
  }, [occupation, pricingMethod, reloadKey, token]);

  return (
    <JobPageShell>
      <Link className="profile-back-link" to="/dashboard"><ArrowLeft size={15} /> Dashboard</Link>
      <div className="job-page-title">
        <div>
          <p className="form-eyebrow">Local opportunities</p>
          <h1>Browse jobs</h1>
          <p className="dashboard-description">Find work that matches your skills and schedule.</p>
        </div>
        {hasEmployerAccess && (
          <Link className="profile-secondary-button" to="/jobs/new">
            <Plus size={16} /> Post a job
          </Link>
        )}
      </div>
      <form className="job-filters" onSubmit={(event) => event.preventDefault()}>
        <label className="profile-field" htmlFor="filter-occupation">
          <span>Occupation</span>
          <input id="filter-occupation" value={occupation} onChange={(event) => setOccupation(event.target.value)} placeholder="Filter by occupation" />
        </label>
        <label className="profile-field" htmlFor="filter-pricing">
          <span>Pricing</span>
          <select id="filter-pricing" value={pricingMethod} onChange={(event) => setPricingMethod(event.target.value)}>
            <option value="">All pricing types</option>
            {Object.entries(pricingLabels).map(([method, label]) => <option key={method} value={method}>{label}</option>)}
          </select>
        </label>
      </form>
      {status === 'loading' && (
        <div className="job-list-grid" role="status" aria-label="Loading jobs">
          {Array.from({ length: 3 }, (_, index) => <div className="job-skeleton" key={index}><span /><span /><span /></div>)}
        </div>
      )}
      {status === 'error' && (
        <div className="job-state-card" role="alert">
          <h2>Jobs could not be loaded</h2>
          <p>{error}</p>
          <button className="profile-secondary-button" type="button" onClick={() => setReloadKey((key) => key + 1)}>Try again</button>
        </div>
      )}
      {status === 'ready' && requirements.length === 0 && (
        <div className="job-state-card">
          <h2>No matching jobs yet</h2>
          <p>Try changing your filters or check back later.</p>
        </div>
      )}
      {status === 'ready' && requirements.length > 0 && (
        <div className="job-list-grid">{requirements.map((requirement) => <JobCard key={requirementId(requirement)} requirement={requirement} />)}</div>
      )}
    </JobPageShell>
  );
}

export function JobPostingPage() {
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
          <h1>Employer access required</h1>
          <p>You need an employer profile to post a job.</p>
          <Link className="profile-secondary-button" to="/profiles/employer">Set up employer profile</Link>
        </div>
      </JobPageShell>
    );
  }

  return (
    <JobPageShell>
      <Link className="profile-back-link" to="/dashboard"><ArrowLeft size={15} /> Dashboard</Link>
      <div className="job-page-title">
        <div>
          <p className="form-eyebrow">For employers</p>
          <h1>Post a job</h1>
          <p className="dashboard-description">Share the work details and connect with local workers.</p>
        </div>
      </div>
      <div className="profile-card job-form-card">
        <RequirementForm onSave={createRequirement} />
      </div>
    </JobPageShell>
  );
}

export function JobDetailsPage() {
  const { token, user } = useAuth();
  const { id } = useParams();
  const [requirement, setRequirement] = useState(null);
  const [status, setStatus] = useState('loading');
  const [loadedId, setLoadedId] = useState(null);
  const [error, setError] = useState('');
  const [applyDraft, setApplyDraft] = useState({ requirementId: null, message: '', offerAmount: '' });
  const [applyState, setApplyState] = useState(null);

  useEffect(() => {
    let active = true;
    jobsApi.getById(token, id)
      .then((result) => {
        if (active) {
          setRequirement(result);
          setLoadedId(id);
          setStatus('ready');
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(getApiErrorMessage(requestError));
          setLoadedId(id);
          setStatus('error');
        }
      });
    return () => { active = false; };
  }, [id, token]);

  if (status === 'loading' || loadedId !== id) {
    return <JobPageShell><div className="job-skeleton" role="status" aria-label="Loading job details"><span /><span /><span /></div></JobPageShell>;
  }
  if (status === 'error') {
    return <JobPageShell><div className="job-state-card" role="alert"><h1>Job details unavailable</h1><p>{error}</p><Link className="profile-secondary-button" to="/jobs">Browse jobs</Link></div></JobPageShell>;
  }

  const employer = requirement.employer;
  const employerName = typeof employer === 'object'
    ? employer.displayName ?? employer.name ?? employer.email
    : null;
  const closed = requirement.status !== 'open';
  const requirementKey = requirementId(requirement);
  const hasWorkerAccess = user?.capabilities?.includes('worker') ?? false;
  const currentApplyDraft = applyDraft.requirementId === requirementKey
    ? applyDraft
    : { requirementId: requirementKey, message: '', offerAmount: '' };
  const currentApplyState = applyState?.requirementId === requirementKey ? applyState : null;
  const isApplying = currentApplyState?.status === 'loading';
  const hasApplied = currentApplyState?.status === 'applied';

  async function submitApplication(event) {
    event.preventDefault();
    if (!hasWorkerAccess || closed || hasApplied || isApplying) return;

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
          error: 'Enter an offer amount greater than 0 and no more than 10000000.',
        });
        return;
      }
      payload.offer = { amount };
    }

    setApplyState({ requirementId: requirementKey, status: 'loading' });
    try {
      await applicationsApi.apply(token, requirementKey, payload);
      setApplyState({
        requirementId: requirementKey,
        status: 'applied',
        message: 'Your application has been submitted.',
      });
    } catch (requestError) {
      const messageFromApi = getApiErrorMessage(requestError);
      if (messageFromApi === 'You have already applied to this requirement') {
        setApplyState({
          requirementId: requirementKey,
          status: 'applied',
          message: messageFromApi,
        });
      } else {
        setApplyState({
          requirementId: requirementKey,
          status: 'error',
          error: messageFromApi,
        });
      }
    }
  }

  return (
    <JobPageShell>
      <Link className="profile-back-link" to="/jobs"><ArrowLeft size={15} /> Browse jobs</Link>
      <article className="profile-card job-details-card">
        <div className="job-detail-heading">
          <div>
            <p className="form-eyebrow">{requirement.occupation}</p>
            <h1>{requirement.title}</h1>
            <p className="job-detail-location"><MapPin size={16} />{locationText(requirement.workLocation)}</p>
          </div>
          <div className="job-detail-badges">
            <PricingBadge method={requirement.pricing?.method} />
            <span className={`job-status-badge status-${requirement.status}`}>{requirement.status}</span>
          </div>
        </div>
        <section className="job-detail-section">
          <h2>About this work</h2>
          <p className="job-description">{requirement.description || 'No description provided.'}</p>
          {requirement.requiredSkills?.length > 0 && (
            <div className="job-skills">
              <h3>Required skills</h3>
              <ul>{requirement.requiredSkills.map((skill) => <li key={skill}>{skill}</li>)}</ul>
            </div>
          )}
        </section>
        <div className="job-detail-facts">
          <div><CalendarDays size={18} /><span><b>Work starts</b>{formatDate(requirement.schedule?.startAt)}</span></div>
          <div><Clock3 size={18} /><span><b>Duration</b>{requirement.schedule?.durationHours ? `${requirement.schedule.durationHours} hours` : 'Not specified'}</span></div>
          <div><UsersRound size={18} /><span><b>Vacancies</b>{requirement.vacanciesTotal} total · {requirement.vacanciesFilled ?? 0} filled</span></div>
          <div><MapPin size={18} /><span><b>Work address</b>{[requirement.workLocation?.address, locationText(requirement.workLocation)].filter(Boolean).join(' · ')}</span></div>
        </div>
        <section className="job-detail-section job-employer-info">
          <h2>Employer</h2>
          <p>{employerName || 'Employer profile details are not available.'}</p>
        </section>
        <section className="job-detail-section job-compensation">
          <h2>Compensation</h2>
          <p>{formatCompensation(requirement.pricing)}</p>
          <PricingBadge method={requirement.pricing?.method} />
        </section>
        <div className="job-apply-area">
          {closed && <p className="job-apply-message" role="status">This job is closed and is no longer accepting applications.</p>}
          {!closed && !hasWorkerAccess && (
            <div className="job-apply-message" role="status">
              <p>Worker access is required to apply for this job.</p>
              <Link to="/profiles/worker">Set up worker profile</Link>
            </div>
          )}
          {!closed && hasWorkerAccess && hasApplied && (
            <div className="job-apply-message" role="status">
              <p>{currentApplyState.message}</p>
              <Link to="/applications">View my applications</Link>
            </div>
          )}
          {!closed && hasWorkerAccess && !hasApplied && (
            <form className="job-application-form" onSubmit={submitApplication} aria-busy={isApplying}>
              {requirement.pricing?.method === 'open_to_offers' && (
                <label className="profile-field" htmlFor="application-offer">
                  <span>Your offer amount</span>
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
                <span>Cover note (optional)</span>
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
                {isApplying ? 'Submitting application…' : 'Apply'}
              </button>
            </form>
          )}
        </div>
      </article>
    </JobPageShell>
  );
}

export function EmployerJobsPage() {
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
      setRequirements(result.data ?? []);
      setError('');
      setStatus('ready');
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
      setStatus('error');
    }
  }, [token]);

  useEffect(() => {
    if (!hasEmployerAccess) return undefined;

    let active = true;
    jobsApi.listMine(token, { page: 1, limit: 50 })
      .then((result) => {
        if (active) {
          setRequirements(result.data ?? []);
          setError('');
          setStatus('ready');
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(getApiErrorMessage(requestError));
          setStatus('error');
        }
      });
    return () => { active = false; };
  }, [hasEmployerAccess, token]);

  async function saveUpdate(id, payload) {
    const updated = await jobsApi.update(token, id, payload);
    setRequirements((current) => current.map((item) => requirementId(item) === id ? updated : item));
    setEditingId(null);
  }

  async function closeJob(requirement) {
    if (!window.confirm(`Close "${requirement.title}"? Workers will no longer see it in the job listings.`)) return;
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
          <h1>Employer access required</h1>
          <p>You need an employer profile to manage posted jobs.</p>
          <Link className="profile-secondary-button" to="/profiles/employer">Set up employer profile</Link>
        </div>
      </JobPageShell>
    );
  }

  return (
    <JobPageShell>
      <Link className="profile-back-link" to="/dashboard"><ArrowLeft size={15} /> Dashboard</Link>
      <div className="job-page-title">
        <div>
          <p className="form-eyebrow">For employers</p>
          <h1>My posted jobs</h1>
          <p className="dashboard-description">Manage your job requirements and their status.</p>
        </div>
        <Link className="profile-secondary-button" to="/jobs/new"><Plus size={16} /> Post a job</Link>
      </div>
      {actionError && <div className="form-alert" role="alert">{actionError}</div>}
      {status === 'loading' && <div className="job-skeleton" role="status" aria-label="Loading your jobs"><span /><span /><span /></div>}
      {status === 'error' && <div className="job-state-card" role="alert"><h2>Your jobs could not be loaded</h2><p>{error}</p><button className="profile-secondary-button" type="button" onClick={() => { setStatus('loading'); loadJobs(); }}>Try again</button></div>}
      {status === 'ready' && requirements.length === 0 && <div className="job-state-card"><h2>No jobs posted yet</h2><p>Post a requirement to start connecting with workers.</p><Link className="profile-secondary-button" to="/jobs/new"><Plus size={16} /> Post a job</Link></div>}
      {status === 'ready' && requirements.length > 0 && (
        <div className="employer-job-list">
          {requirements.map((requirement) => {
            const id = requirementId(requirement);
            return (
              <article className="profile-card employer-job-card" key={id}>
                <div className="employer-job-heading">
                  <div><p className="form-eyebrow">{requirement.occupation}</p><h2>{requirement.title}</h2></div>
                  <span className={`job-status-badge status-${requirement.status}`}>{requirement.status}</span>
                </div>
                <p className="job-card-description">{locationText(requirement.workLocation)} · {formatCompensation(requirement.pricing)} · {requirement.vacanciesTotal} vacancies</p>
                <div className="employer-job-actions">
                  <Link className="profile-secondary-button" to={`/jobs/${id}`}>View details <ArrowRight size={15} /></Link>
                  {requirement.status === 'open' && (
                    <>
                      <button className="profile-secondary-button" type="button" onClick={() => setEditingId(editingId === id ? null : id)}>{editingId === id ? 'Cancel edit' : 'Edit requirement'}</button>
                      <button className="job-close-button" type="button" onClick={() => closeJob(requirement)}>Close job</button>
                    </>
                  )}
                </div>
                {editingId === id && requirement.status === 'open' && (
                  <div className="job-edit-form"><h3>Edit requirement</h3><RequirementForm requirement={requirement} onSave={(payload) => saveUpdate(id, payload)} onCancel={() => setEditingId(null)} /></div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </JobPageShell>
  );
}
