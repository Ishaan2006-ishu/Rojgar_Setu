import { useEffect, useId, useRef } from 'react';
import {
  BriefcaseBusiness,
  CalendarDays,
  Clock3,
  MapPin,
  UserRound,
  X,
} from 'lucide-react';
import { APPLICATION_STATUS } from '../../services/applications.js';
import { useLanguage } from '../../i18n/useLanguage.js';
import ErrorState from '../common/ErrorState.jsx';
import LoadingState from '../common/LoadingState.jsx';
import ApplicationStatusBadge from '../status/ApplicationStatusBadge.jsx';

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function nameOf(profile) {
  if (typeof profile === 'string') {
    return /^[a-f\d]{24}$/i.test(profile) ? '' : profile;
  }
  return profile?.displayName
    ?? profile?.name
    ?? profile?.fullName
    ?? profile?.userId?.name
    ?? profile?.user?.displayName
    ?? profile?.user?.name
    ?? profile?.email
    ?? '';
}

function formatDate(value, t, options = { dateStyle: 'medium', timeStyle: 'short' }) {
  if (!value) return t('common.notAvailable', 'Not available');
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? t('common.notAvailable', 'Not available')
    : new Intl.DateTimeFormat(undefined, options).format(date);
}

function locationOf(location, t) {
  return [location?.area, location?.city].filter(Boolean).join(', ') || t('common.notSpecified', 'Not specified');
}

function formatPricing(pricing, t) {
  if (!pricing) return t('common.notSpecified', 'Not specified');
  if (pricing.method === 'open_to_offers') return t('jobs.openToOffers', 'Open to offers');
  if (pricing.method === 'negotiable') return t('jobs.negotiable', 'Negotiable');
  if (pricing.amount == null) return t('jobs.compensationToDiscuss', 'Compensation to discuss');

  const amount = new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: pricing.currency || 'INR',
    maximumFractionDigits: 2,
  }).format(pricing.amount);
  const unit = pricing.unit?.replace('per_', ' / ') ?? '';
  return `${amount}${unit}`;
}

function formatExpectedCompensation(compensation) {
  if (!compensation) return '';
  const currency = compensation.currency || 'INR';
  const minimum = compensation.min;
  const maximum = compensation.max;
  if (minimum == null && maximum == null) return '';

  const formatAmount = (value) => new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(value);
  const range = minimum != null && maximum != null
    ? `${formatAmount(minimum)}–${formatAmount(maximum)}`
    : formatAmount(minimum ?? maximum);
  return `${range} / ${compensation.unit || 'day'}`;
}

function Detail({ label, children, icon: Icon }) {
  if (children === undefined || children === null || children === '') return null;

  return (
    <div className="flex min-w-0 items-start gap-2.5">
      {Icon && <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#458568]" />}
      <div className="min-w-0">
        <dt className="text-xs font-medium text-[#71817a]">{label}</dt>
        <dd className="m-0 mt-0.5 break-words text-sm font-medium leading-6 text-[#365248]">{children}</dd>
      </div>
    </div>
  );
}

function ActionButton({ children, onClick, disabled, variant = 'secondary' }) {
  const variantClass = variant === 'primary'
    ? 'border-transparent bg-[#176345] text-white shadow-[0_7px_15px_rgba(23,99,69,0.16)] hover:bg-[#124e37]'
    : variant === 'danger'
      ? 'border-[#f1c8c0] bg-[#fff7f5] text-[#8d352d] hover:bg-[#fff0ed]'
      : 'border-[#dce5df] bg-white text-[#365248] hover:bg-[#f5f8f6]';

  return (
    <button
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#458568] disabled:cursor-wait disabled:opacity-60 ${variantClass}`}
      type="button"
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

export default function ApplicationDetailsModal({
  isOpen = false,
  application,
  role,
  requirement: requirementProp,
  worker: workerProp,
  employer: employerProp,
  isLoading = false,
  detailsLoading = false,
  detailsError = '',
  onRetryDetails,
  onClose,
  onAccept,
  onReject,
  onWithdraw,
}) {
  const { t } = useLanguage();
  const closeButtonRef = useRef(null);
  const previouslyFocusedRef = useRef(null);
  const titleId = useId();
  const detailsId = useId();

  useEffect(() => {
    if (!isOpen) return undefined;

    previouslyFocusedRef.current = document.activeElement;
    closeButtonRef.current?.focus();
    return () => previouslyFocusedRef.current?.focus?.();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !isLoading) {
        event.preventDefault();
        onClose?.();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, onClose]);

  if (!isOpen || !application) return null;

  const requirement = isRecord(requirementProp)
    ? { ...(isRecord(application.requirement) ? application.requirement : {}), ...requirementProp }
    : isRecord(application.requirement)
      ? application.requirement
      : undefined;
  const worker = isRecord(application.worker) ? application.worker : workerProp;
  const employer = employerProp ?? requirement?.employer ?? application.employer;
  const isPending = application.status === APPLICATION_STATUS.PENDING;
  const requirementTitle = requirement?.title
    ?? application.requirementTitle
    ?? t('applications.detailsUnavailable', 'Requirement details unavailable');
  const employerName = nameOf(employer);
  const workerName = nameOf(worker);
  const location = requirement?.workLocation;
  const compensation = application.offer ?? requirement?.pricing;
  const startAt = requirement?.schedule?.startAt;
  const confirmDisabled = isLoading;

  function closeFromBackdrop(event) {
    if (event.target === event.currentTarget && !isLoading) onClose?.();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#103b31]/55 p-3 sm:p-5"
      onMouseDown={closeFromBackdrop}
    >
      <section
        aria-labelledby={titleId}
        aria-describedby={detailsId}
        aria-modal="true"
        className="my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#dce5df] bg-white shadow-2xl sm:max-h-[calc(100dvh-2.5rem)]"
        role="dialog"
      >
        <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[#e5ece7] bg-white/95 px-5 py-5 backdrop-blur sm:px-7">
          <div className="min-w-0">
            <p className="mb-1 text-xs font-bold uppercase tracking-wide text-[#458568]">
              {role === 'employer'
                ? t('applications.receivedLabel', 'Application received')
                : t('applications.details', 'Application details')}
            </p>
            <h2 id={titleId} className="m-0 text-xl font-semibold tracking-tight text-[#18372e] sm:text-2xl">
              {requirementTitle}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <ApplicationStatusBadge status={application.status} />
            <button
              ref={closeButtonRef}
              aria-label={t('applications.closeDetails', 'Close application details')}
              className="grid h-9 w-9 place-items-center rounded-lg border border-[#dce5df] text-[#53675d] transition-colors hover:bg-[#f5f8f6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#458568]"
              type="button"
              onClick={() => onClose?.()}
              disabled={isLoading}
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div id={detailsId} className="space-y-6 p-5 sm:p-7">
          {detailsLoading && <LoadingState message="Loading complete job details..." />}
          {detailsError && <ErrorState message={detailsError} onRetry={onRetryDetails} />}
          <section aria-labelledby={`${titleId}-requirement`}>
            <h3 id={`${titleId}-requirement`} className="mb-3 flex items-center gap-2 text-sm font-bold text-[#244238]">
              <BriefcaseBusiness aria-hidden="true" className="h-4 w-4 text-[#458568]" />
              {t('jobs.details', 'Job / requirement')}
            </h3>
            <dl className="grid gap-4 rounded-xl border border-[#e3ebe5] bg-[#f9fbf9] p-4 sm:grid-cols-2">
              <Detail label={t('applications.occupation', 'Occupation')}>{requirement?.occupation ?? application.occupation ?? t('common.notSpecified', 'Not specified')}</Detail>
              <Detail label={t('applications.workLocation', 'Work location')} icon={MapPin}>{locationOf(location, t)}</Detail>
              {requirement?.description && (
                <div className="sm:col-span-2">
                  <Detail label={t('jobs.description', 'Description')}>{requirement.description}</Detail>
                </div>
              )}
              {requirement?.requiredSkills?.length > 0 && (
                <div className="sm:col-span-2">
                  <Detail label={t('jobs.requiredSkillsHeading', 'Required skills')}>{requirement.requiredSkills.join(', ')}</Detail>
                </div>
              )}
            </dl>
          </section>

          <section aria-labelledby={`${titleId}-schedule`}>
            <h3 id={`${titleId}-schedule`} className="mb-3 flex items-center gap-2 text-sm font-bold text-[#244238]">
              <CalendarDays aria-hidden="true" className="h-4 w-4 text-[#458568]" />
              {t('applications.scheduleCompensation', 'Schedule and compensation')}
            </h3>
            <dl className="grid gap-4 rounded-xl border border-[#e3ebe5] bg-[#f9fbf9] p-4 sm:grid-cols-2">
              <Detail label={t('jobs.workStarts', 'Work starts')} icon={CalendarDays}>
                {startAt ? formatDate(startAt, t) : t('common.notSpecified', 'Not specified')}
              </Detail>
              <Detail label={t('hirings.workDuration', 'Duration')} icon={Clock3}>
                {requirement?.schedule?.durationHours
                  ? `${requirement.schedule.durationHours} ${t('common.hours', 'hours')}`
                  : t('common.notSpecified', 'Not specified')}
              </Detail>
              <Detail label={application.offer
                ? t('applications.applicantOffer', 'Applicant offer')
                : t('applications.requirementCompensation', 'Requirement compensation')}>
                {formatPricing(compensation, t)}
              </Detail>
              {requirement?.schedule?.endAt && (
                <Detail label={t('jobs.workEnds', 'Work ends')}>{formatDate(requirement.schedule.endAt, t)}</Detail>
              )}
            </dl>
          </section>

          {role === 'employer' ? (
            <section aria-labelledby={`${titleId}-worker`}>
              <h3 id={`${titleId}-worker`} className="mb-3 flex items-center gap-2 text-sm font-bold text-[#244238]">
                <UserRound aria-hidden="true" className="h-4 w-4 text-[#458568]" />
                {t('applications.applicantProfile', 'Applicant profile')}
              </h3>
              <dl className="grid gap-4 rounded-xl border border-[#e3ebe5] bg-[#f9fbf9] p-4 sm:grid-cols-2">
                <Detail label={t('applications.name', 'Name')}>{workerName || t('applications.applicantNameUnavailable', 'Applicant name unavailable')}</Detail>
                <Detail label={t('applications.occupation', 'Occupation')}>{worker?.occupation ?? t('common.notSpecified', 'Not specified')}</Detail>
                <Detail label="Experience">
                  {Number.isFinite(worker?.experienceYears)
                    ? `${worker.experienceYears} ${worker.experienceYears === 1 ? t('common.year', 'year') : t('common.years', 'years')}`
                    : t('common.notSpecified', 'Not specified')}
                </Detail>
                <Detail label={t('profile.location', 'Location')}>{locationOf(worker?.location, t)}</Detail>
                {worker?.skills?.length > 0 && (
                  <div className="sm:col-span-2">
                    <Detail label={t('profile.skills', 'Skills')}>{worker.skills.join(', ')}</Detail>
                  </div>
                )}
                {worker?.bio && (
                  <div className="sm:col-span-2">
                    <Detail label={t('profile.about', 'About')}>{worker.bio}</Detail>
                  </div>
                )}
                {formatExpectedCompensation(worker?.expectedCompensation) && (
                  <Detail label={t('profile.expectedCompensation', 'Expected compensation')}>
                    {formatExpectedCompensation(worker.expectedCompensation)}
                  </Detail>
                )}
              </dl>
            </section>
          ) : (
            <section aria-labelledby={`${titleId}-employer`}>
              <h3 id={`${titleId}-employer`} className="mb-3 flex items-center gap-2 text-sm font-bold text-[#244238]">
                <UserRound aria-hidden="true" className="h-4 w-4 text-[#458568]" />
                {t('applications.employer', 'Employer')}
              </h3>
              <dl className="grid gap-4 rounded-xl border border-[#e3ebe5] bg-[#f9fbf9] p-4 sm:grid-cols-2">
                <Detail label={t('applications.name', 'Name')}>{employerName || t('applications.employerDetailsUnavailable', 'Employer details unavailable')}</Detail>
                <Detail label={t('profile.employerCategory', 'Business category')}>{employer?.businessCategory}</Detail>
                <Detail label={t('profile.location', 'Location')}>{locationOf(employer?.location, t)}</Detail>
                {employer?.description && (
                  <div className="sm:col-span-2">
                    <Detail label={t('profile.about', 'About')}>{employer.description}</Detail>
                  </div>
                )}
              </dl>
            </section>
          )}

          {application.message && (
            <section aria-labelledby={`${titleId}-message`}>
              <h3 id={`${titleId}-message`} className="mb-2 text-sm font-bold text-[#244238]">
                {t('applications.coverNote', 'Cover note')}
              </h3>
              <p className="m-0 whitespace-pre-wrap rounded-xl border border-[#e3ebe5] bg-[#f9fbf9] p-4 text-sm leading-6 text-[#53675d]">
                {application.message}
              </p>
            </section>
          )}

          <dl className="grid gap-4 border-t border-[#e5ece7] pt-4 sm:grid-cols-2">
            <Detail label={t('applications.applied', 'Applied')} icon={CalendarDays}>{formatDate(application.createdAt, t)}</Detail>
            <Detail label={t('applications.lastUpdated', 'Last updated')} icon={Clock3}>{formatDate(application.updatedAt, t)}</Detail>
            {application.reviewedAt && (
              <Detail label={t('applications.reviewed', 'Reviewed')} icon={CalendarDays}>{formatDate(application.reviewedAt, t)}</Detail>
            )}
            {application.withdrawnAt && (
              <Detail label={t('status.withdrawn', 'Withdrawn')} icon={CalendarDays}>{formatDate(application.withdrawnAt, t)}</Detail>
            )}
          </dl>
        </div>

        <footer className="flex flex-col-reverse gap-2 border-t border-[#e5ece7] bg-[#f9fbf9] px-5 py-4 sm:flex-row sm:justify-end sm:px-7">
          <ActionButton onClick={() => onClose?.()} disabled={isLoading}>{t('common.close', 'Close')}</ActionButton>
          {role === 'employer' && isPending && (
            <>
              <ActionButton
                variant="danger"
                onClick={() => onReject?.(application)}
                disabled={confirmDisabled || !onReject}
              >
                {t('applications.rejectAction', 'Reject')}
              </ActionButton>
              <ActionButton
                variant="primary"
                onClick={() => onAccept?.(application)}
                disabled={confirmDisabled || !onAccept}
              >
                {t('applications.acceptAction', 'Accept')}
              </ActionButton>
            </>
          )}
          {role === 'worker' && isPending && (
            <ActionButton
              variant="danger"
              onClick={() => onWithdraw?.(application)}
              disabled={confirmDisabled || !onWithdraw}
            >
              {t('applications.withdrawAction', 'Withdraw')}
            </ActionButton>
          )}
        </footer>
      </section>
    </div>
  );
}
