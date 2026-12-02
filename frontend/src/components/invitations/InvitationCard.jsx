import { useState } from 'react';
import {
  BriefcaseBusiness,
  CalendarDays,
  MapPin,
  MessageSquareText,
  UserRound,
} from 'lucide-react';
import { INVITATION_STATUS } from '../../services/invitations.js';
import { useLanguage } from '../../i18n/useLanguage.js';
import StartChatLink from '../chat/StartChatLink.jsx';
import ConfirmationDialog from '../common/ConfirmationDialog.jsx';
import InvitationStatusBadge from '../status/InvitationStatusBadge.jsx';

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

function ActionButton({ children, onClick, disabled, variant }) {
  const variantClass = variant === 'primary'
    ? 'border-transparent bg-[#176345] text-white shadow-[0_7px_15px_rgba(23,99,69,0.16)] hover:bg-[#124e37]'
    : 'border-[#f1c8c0] bg-[#fff7f5] text-[#8d352d] hover:bg-[#fff0ed]';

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

export default function InvitationCard({
  invitation,
  role,
  requirement: requirementProp,
  employer: employerProp,
  worker: workerProp,
  isProcessing = false,
  onAccept,
  onReject,
  onInitiateHiring,
  hasHiring = false,
}) {
  const { t } = useLanguage();
  const [confirmationAction, setConfirmationAction] = useState(null);
  const requirement = isRecord(invitation?.requirement)
    ? invitation.requirement
    : requirementProp;
  const employer = employerProp
    ?? (isRecord(invitation?.employer) ? invitation.employer : invitation?.employerProfile);
  const worker = workerProp
    ?? (isRecord(invitation?.workerProfile) ? invitation.workerProfile : invitation?.worker);
  const isPending = invitation?.status === INVITATION_STATUS.PENDING;
  const canRespond = role === 'worker' && isPending;
  const title = requirement?.title ?? invitation?.requirementTitle
    ?? t('invitations.detailsUnavailable', 'Requirement details unavailable');
  const personName = role === 'worker' ? nameOf(employer) : nameOf(worker);
  const personLabel = role === 'worker'
    ? t('invitations.employer', 'Employer')
    : t('invitations.invitedWorker', 'Invited worker');
  const occupation = role === 'worker' ? requirement?.occupation : worker?.occupation;
  const personLocation = role === 'worker'
    ? locationOf(employer?.location)
    : locationOf(worker?.location);
  const dateLabel = role === 'worker'
    ? t('invitations.receivedDate', 'Received')
    : t('invitations.sentDate', 'Sent');

  function requestDecision(action) {
    if (!canRespond || isProcessing || !(action === 'accept' ? onAccept : onReject)) return;
    setConfirmationAction(action);
  }

  function confirmDecision() {
    const callback = confirmationAction === 'accept' ? onAccept : onReject;
    if (canRespond && !isProcessing && callback) {
      setConfirmationAction(null);
      callback(invitation);
    }
  }

  return (
    <>
      <article className="w-full rounded-2xl border border-[#e3ebe5] bg-white p-5 shadow-sm transition-shadow hover:shadow-md sm:p-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#458568]">
              <BriefcaseBusiness aria-hidden="true" className="h-4 w-4" />
              {role === 'worker'
                ? t('invitations.receivedLabel', 'Invitation received')
                : t('invitations.sentLabel', 'Invitation sent')}
            </p>
            <h2 className="m-0 text-lg font-semibold tracking-tight text-[#18372e]">{title}</h2>
            {occupation && <p className="mb-0 mt-1 text-sm text-[#71817a]">{occupation}</p>}
          </div>
          <InvitationStatusBadge status={invitation?.status} />
        </header>

        <dl className="mt-5 grid gap-3 border-t border-[#e5ece7] pt-4 text-sm sm:grid-cols-2">
          <div className="flex min-w-0 items-start gap-2 text-[#53675d]">
            <UserRound aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#458568]" />
            <div className="min-w-0">
              <dt className="text-xs font-medium text-[#71817a]">{personLabel}</dt>
              <dd className="m-0 truncate font-semibold text-[#365248]">
                {personName || (role === 'worker'
                  ? t('invitations.employerUnavailable', 'Employer details unavailable')
                  : t('invitations.workerUnavailable', 'Worker details unavailable'))}
              </dd>
              {role === 'worker' && employer?.businessCategory && (
                <dd className="m-0 mt-0.5 text-xs text-[#71817a]">{employer.businessCategory}</dd>
              )}
              {personLocation && <dd className="m-0 mt-0.5 text-xs text-[#71817a]">{personLocation}</dd>}
            </div>
          </div>
          <div className="flex items-start gap-2 text-[#53675d]">
            <CalendarDays aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#458568]" />
            <div>
              <dt className="text-xs font-medium text-[#71817a]">{dateLabel}</dt>
              <dd className="m-0 font-semibold text-[#365248]">{formatDate(invitation?.createdAt, t)}</dd>
            </div>
          </div>
        </dl>

        {requirement?.description && (
          <p className="mb-0 mt-4 text-sm leading-6 text-[#71817a]">{requirement.description}</p>
        )}
        {invitation?.message && (
          <p className="mb-0 mt-4 flex items-start gap-2 rounded-xl border border-[#e3ebe5] bg-[#f9fbf9] p-3.5 text-sm leading-6 text-[#53675d]">
            <MessageSquareText aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-[#458568]" />
            <span className="whitespace-pre-wrap">{invitation.message}</span>
          </p>
        )}
        {requirement?.workLocation && (
          <p className="mb-0 mt-4 flex items-center gap-2 text-xs text-[#71817a]">
            <MapPin aria-hidden="true" className="h-4 w-4 shrink-0 text-[#458568]" />
            {locationOf(requirement.workLocation) || t('invitations.locationUnavailable', 'Location not specified')}
          </p>
        )}

        {canRespond && (
          <div className="mt-5 flex flex-wrap gap-2" aria-busy={isProcessing}>
            <ActionButton
              variant="primary"
              onClick={() => requestDecision('accept')}
              disabled={isProcessing || !onAccept}
            >
              {t('invitations.accept', 'Accept')}
            </ActionButton>
            <ActionButton
              onClick={() => requestDecision('reject')}
              disabled={isProcessing || !onReject}
            >
              {t('invitations.reject', 'Reject')}
            </ActionButton>
          </div>
        )}
        {invitation?.status === INVITATION_STATUS.ACCEPTED && (
          <div className="mt-5 flex flex-wrap gap-2">
            <StartChatLink
              contextType="invitation"
              contextId={invitation?._id ?? invitation?.id}
            />
          </div>
        )}
        {role === 'employer' && invitation?.status === INVITATION_STATUS.ACCEPTED && (
          <div className="mt-5 flex flex-wrap gap-2">
            {hasHiring ? (
              <p className="m-0 self-center text-sm font-semibold text-[#176345]" role="status">
                {t('invitations.offerAlreadyCreated', 'Hiring offer already created')}
              </p>
            ) : (
              <ActionButton
                variant="primary"
                onClick={() => onInitiateHiring?.(invitation)}
                disabled={!onInitiateHiring}
              >
                {t('invitations.initiateHiring', 'Initiate hiring')}
              </ActionButton>
            )}
          </div>
        )}
      </article>

      <ConfirmationDialog
        isOpen={Boolean(confirmationAction) && canRespond}
        title={confirmationAction === 'accept'
          ? t('invitations.acceptTitle', 'Accept this invitation?')
          : t('invitations.rejectTitle', 'Reject this invitation?')}
        message={
          confirmationAction === 'accept'
            ? t('invitations.acceptMessage', 'Accept the invitation for {{title}}?').replace('{{title}}', title)
            : t('invitations.rejectMessage', 'Reject the invitation for {{title}}?').replace('{{title}}', title)
        }
        confirmLabel={confirmationAction === 'accept'
          ? t('invitations.acceptInvitation', 'Accept invitation')
          : t('invitations.rejectInvitation', 'Reject invitation')}
        cancelLabel={t('invitations.keepInvitation', 'Keep invitation')}
        variant={confirmationAction === 'accept' ? 'primary' : 'danger'}
        isLoading={isProcessing}
        onConfirm={confirmDecision}
        onCancel={() => setConfirmationAction(null)}
      />
    </>
  );
}
