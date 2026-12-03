import { ArrowRight, BriefcaseBusiness, MapPin, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../i18n/useLanguage.js';

function recordId(record) {
  return record?._id ?? record?.id;
}

function locationLabel(location, fallback) {
  return [location?.area, location?.city].filter(Boolean).join(', ') || fallback;
}

function compensationLabel(pricing, t, language) {
  if (!pricing?.amount) {
    const key = pricing?.method === 'open_to_offers' ? 'openToOffers' : pricing?.method;
    return t(`jobs.${key}`, 'Compensation to discuss');
  }

  const locale = language === 'hi' ? 'hi-IN' : 'en-IN';
  const amount = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: pricing.currency || 'INR',
    maximumFractionDigits: 2,
  }).format(pricing.amount);
  const unit = pricing.unit?.replace('per_', ' / ') ?? '';
  return `${amount}${unit}`;
}

function RecommendationReasons({ reasons = [], t }) {
  if (reasons.length === 0) return null;

  const labels = {
    occupation_match: 'scoreReasonOccupation',
    skills_match: 'scoreReasonSkills',
    location_match: 'scoreReasonLocation',
    experience_match: 'scoreReasonExperience',
    availability_match: 'scoreReasonAvailability',
  };

  return (
    <ul className="flex flex-wrap gap-2 p-0" aria-label={t('matching.matchReasons', 'Why this matches')}>
      {reasons.map((reason) => (
        <li
          className="list-none rounded-full bg-[#eef7f0] px-3 py-1 text-xs font-semibold text-[#246340]"
          key={reason}
        >
          {labels[reason] ? t(`matching.${labels[reason]}`, reason) : reason}
        </li>
      ))}
    </ul>
  );
}

export function MatchPercentage({ score }) {
  const { t } = useLanguage();
  const percentage = Number.isFinite(Number(score))
    ? Math.max(0, Math.min(100, Math.round(Number(score))))
    : 0;

  return (
    <span
      className="job-pricing-badge"
      aria-label={t('matching.matchScore', '{{score}}% match').replace('{{score}}', String(percentage))}
    >
      {t('matching.matchScore', '{{score}}% match').replace('{{score}}', String(percentage))}
    </span>
  );
}

export function RecommendedJobCard({ job }) {
  const { language, t } = useLanguage();
  const id = recordId(job);
  const employerName = job.employer?.name
    ?? job.employer?.displayName
    ?? job.employerName
    ?? t('matching.employerUnavailable', 'Employer details unavailable');

  return (
    <article className="job-card recommendation-card">
      <div className="job-card-heading">
        <div className="min-w-0">
          <p className="form-eyebrow">{job.occupation}</p>
          <h2><Link to={`/jobs/${id}`}>{job.title}</Link></h2>
        </div>
        <MatchPercentage score={job.match?.score} />
      </div>
      <p className="job-card-description">{job.description}</p>
      <div className="job-card-meta">
        <span><BriefcaseBusiness size={15} />{employerName}</span>
        <span><MapPin size={15} />{locationLabel(job.workLocation, t('states.locationUnavailable', 'Location not specified'))}</span>
        <span>{compensationLabel(job.pricing, t, language)}</span>
      </div>
      <RecommendationReasons reasons={job.match?.reasons} t={t} />
      <div className="flex flex-wrap items-center gap-3">
        <Link className="job-card-link" to={`/jobs/${id}`}>
          {t('common.viewDetails', 'View details')} <ArrowRight size={15} />
        </Link>
        <Link className="profile-secondary-button" to={`/jobs/${id}`}>
          {t('jobs.apply', 'Apply')}
        </Link>
      </div>
    </article>
  );
}

export function RecommendedWorkerCard({
  worker,
  inviteState = 'idle',
  inviteError = '',
  onInvite,
}) {
  const { t } = useLanguage();
  const id = recordId(worker);
  const name = worker.name
    ?? worker.displayName
    ?? t('matching.workerNameUnavailable', 'Worker');
  const isSending = inviteState === 'sending';
  const alreadyInvited = inviteState === 'sent';

  return (
    <article className="worker-card recommendation-card">
      <div className="job-card-heading">
        <div className="min-w-0">
          <p className="form-eyebrow">{worker.occupation}</p>
          <h2>{name}</h2>
        </div>
        <MatchPercentage score={worker.match?.score} />
      </div>
      <p className="experience">
        <UserRound size={15} /> {worker.experienceYears ?? 0} {t('common.years', 'years')}
      </p>
      <p className="location">
        <MapPin size={15} />
        {locationLabel(worker.location, t('states.locationUnavailable', 'Location not specified'))}
      </p>
      <p className="skills">
        {worker.skills?.length ? worker.skills.join(', ') : t('common.notSpecified', 'Not specified')}
      </p>
      <RecommendationReasons reasons={worker.match?.reasons} t={t} />
      {inviteError && <p className="form-alert" role="alert">{inviteError}</p>}
      {alreadyInvited && (
        <p className="form-alert success" role="status">
          {t('matching.invitationSent', 'Invitation sent successfully.')}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Link className="job-card-link" to={`/discovery/${id}`}>
          {t('matching.viewWorker', 'View worker profile')} <ArrowRight size={15} />
        </Link>
        <button
          className="profile-secondary-button"
          type="button"
          onClick={() => onInvite?.(worker)}
          disabled={isSending || alreadyInvited || !onInvite}
        >
          {isSending
            ? t('matching.sendingInvitation', 'Sending invitation…')
            : alreadyInvited
              ? t('matching.invitationSentButton', 'Invited')
              : t('matching.inviteWorker', 'Invite')}
        </button>
      </div>
    </article>
  );
}

export function RecommendationEmptyState({ children }) {
  return <div className="job-state-card"><p>{children}</p></div>;
}

export function RecommendationLoadingState({ children }) {
  return (
    <div className="recommendation-loading" role="status">
      <span>{children}</span>
      <div className="job-list-grid recommendation-grid" aria-hidden="true">
        {[0, 1, 2].map((item) => <div className="job-skeleton" key={item}><span /><span /></div>)}
      </div>
    </div>
  );
}

export function RecommendationSection({
  title,
  description,
  status,
  loadingText,
  error,
  emptyText,
  onRetry,
  children,
}) {
  const { t } = useLanguage();

  return (
    <section className="recommendation-section" aria-label={title}>
      <div className="job-page-title">
        <div>
          <p className="form-eyebrow">{t('matching.sectionEyebrow', 'Personalized matches')}</p>
          <h2>{title}</h2>
          {description && <p className="dashboard-description">{description}</p>}
        </div>
      </div>
      {status === 'loading' && <RecommendationLoadingState>{loadingText}</RecommendationLoadingState>}
      {status === 'error' && (
        <div className="job-state-card" role="alert">
          <p>{error}</p>
          <button className="profile-secondary-button" type="button" onClick={onRetry}>
            {t('common.retry', 'Try again')}
          </button>
        </div>
      )}
      {status === 'ready' && !children && <RecommendationEmptyState>{emptyText}</RecommendationEmptyState>}
      {status === 'ready' && children}
    </section>
  );
}
