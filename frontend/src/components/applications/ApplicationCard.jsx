import {
  BriefcaseBusiness,
  CalendarDays,
  Eye,
  MessageCircle,
  UserRound,
} from 'lucide-react';
import { APPLICATION_STATUS } from '../../services/applications.js';
import { useLanguage } from '../../i18n/useLanguage.js';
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

function formatDate(value, t) {
  if (!value) return t('states.dateUnavailable', 'Date unavailable');
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? t('states.dateUnavailable', 'Date unavailable')
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

function locationOf(location) {
  return [location?.area, location?.city].filter(Boolean).join(', ');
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

export default function ApplicationCard({
  application,
  role,
  requirement: requirementProp,
  worker: workerProp,
  employer: employerProp,
  isLoading = false,
  onViewDetails,
  onAccept,
  onReject,
  onWithdraw,
  onOpenChat,
  onInitiateHiring,
  hasHiring = false,
}) {
  const { t } = useLanguage();
  const requirement = isRecord(application?.requirement)
    ? application.requirement
    : requirementProp;
  const worker = isRecord(application?.worker) ? application.worker : workerProp;
  const employer = employerProp ?? requirement?.employer ?? application?.employer;
  const isPending = application?.status === APPLICATION_STATUS.PENDING;
  const title = requirement?.title ?? application?.requirementTitle
    ?? t('applications.detailsUnavailable', 'Requirement details unavailable');
  const occupation = role === 'employer'
    ? worker?.occupation
    : requirement?.occupation ?? application?.occupation;
  const personName = role === 'employer' ? nameOf(worker) || t('applications.applicant', 'Applicant') : nameOf(employer);
  const personLocation = role === 'employer' ? locationOf(worker?.location) : locationOf(employer?.location);
  const personLabel = role === 'employer'
    ? t('applications.applicant', 'Applicant')
    : t('applications.employer', 'Employer');
  const experienceYears = worker?.experienceYears;

  return (
    <article className="w-full rounded-2xl border border-[#e3ebe5] bg-white p-5 shadow-sm transition-shadow hover:shadow-md sm:p-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#458568]">
            <BriefcaseBusiness aria-hidden="true" className="h-4 w-4" />
            {role === 'employer'
              ? t('applications.receivedLabel', 'Application received')
              : t('applications.submitted', 'Application submitted')}
          </p>
          <h2 className="m-0 text-lg font-semibold tracking-tight text-[#18372e]">{title}</h2>
          {occupation && <p className="mb-0 mt-1 text-sm text-[#71817a]">{occupation}</p>}
        </div>
        <ApplicationStatusBadge status={application?.status} />
      </header>

      <dl className="mt-5 grid gap-3 border-t border-[#e5ece7] pt-4 text-sm sm:grid-cols-2">
        <div className="flex min-w-0 items-start gap-2 text-[#53675d]">
          {role === 'employer'
            ? <UserRound aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#458568]" />
            : <BriefcaseBusiness aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#458568]" />}
          <div className="min-w-0">
            <dt className="text-xs font-medium text-[#71817a]">{personLabel}</dt>
            <dd className="m-0 truncate font-semibold text-[#365248]">
              {personName || (role === 'worker'
                ? t('applications.employerDetailsUnavailable', 'Employer details unavailable')
                : t('applications.applicant', 'Applicant'))}
            </dd>
            {role === 'employer' && Number.isFinite(experienceYears) && (
              <dd className="m-0 mt-0.5 text-xs text-[#71817a]">
                {experienceYears} {experienceYears === 1 ? t('common.year', 'year') : t('common.years', 'years')} {t('applications.experience', 'experience')}
              </dd>
            )}
            {personLocation && <dd className="m-0 mt-0.5 text-xs text-[#71817a]">{personLocation}</dd>}
          </div>
        </div>
        <div className="flex items-start gap-2 text-[#53675d]">
          <CalendarDays aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#458568]" />
          <div>
            <dt className="text-xs font-medium text-[#71817a]">{t('applications.applied', 'Applied')}</dt>
            <dd className="m-0 font-semibold text-[#365248]">{formatDate(application?.createdAt, t)}</dd>
          </div>
        </div>
      </dl>

      <div className="mt-5 flex flex-wrap gap-2" aria-busy={isLoading}>
        <ActionButton
          onClick={() => onViewDetails?.(application)}
          disabled={isLoading || !onViewDetails}
        >
          <Eye aria-hidden="true" className="h-4 w-4" />
          {t('applications.viewDetails', 'View Details')}
        </ActionButton>
        {role === 'employer' && isPending && (
          <>
            <ActionButton
              variant="primary"
              onClick={() => onAccept?.(application)}
              disabled={isLoading || !onAccept}
            >
              {t('applications.acceptAction', 'Accept')}
            </ActionButton>
            <ActionButton
              variant="danger"
              onClick={() => onReject?.(application)}
              disabled={isLoading || !onReject}
            >
              {t('applications.rejectAction', 'Reject')}
            </ActionButton>
          </>
        )}
        {role === 'worker' && isPending && (
          <ActionButton
            variant="danger"
            onClick={() => onWithdraw?.(application)}
            disabled={isLoading || !onWithdraw}
          >
            {t('applications.withdrawAction', 'Withdraw')}
          </ActionButton>
        )}
        {application?.status === APPLICATION_STATUS.ACCEPTED && (
          <ActionButton
            variant="primary"
            onClick={() => onOpenChat?.(application)}
            disabled={isLoading || !onOpenChat}
          >
            <MessageCircle aria-hidden="true" className="h-4 w-4" />
            {t('applications.openChat', 'Open private chat')}
          </ActionButton>
        )}
        {role === 'employer' && application?.status === APPLICATION_STATUS.ACCEPTED && (
          hasHiring ? (
            <p className="m-0 self-center text-sm font-semibold text-[#176345]" role="status">
              {t('applications.offerAlreadyCreated', 'Hiring offer already created')}
            </p>
          ) : (
            <ActionButton
              variant="primary"
              onClick={() => onInitiateHiring?.(application)}
              disabled={isLoading || !onInitiateHiring}
            >
              {t('applications.initiateHiring', 'Initiate hiring')}
            </ActionButton>
          )
        )}
      </div>
    </article>
  );
}
