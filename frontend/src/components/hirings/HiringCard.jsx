import { useEffect, useState } from 'react';
import {
  CalendarDays,
  Check,
  Clock3,
  Eye,
  X,
} from 'lucide-react';
import { formatCompensation } from '../../services/hirings.js';
import { useLanguage } from '../../i18n/useLanguage.js';
import StartChatLink from '../chat/StartChatLink.jsx';
import { HiringStatusBadge } from '../status/HiringStatusBadge.jsx';

const TERMINAL_STATUSES = new Set(['Rejected', 'Completed', 'Cancelled']);

function normalizedStatus(status) {
  const value = typeof status === 'string' ? status.trim().toLowerCase() : '';
  return value
    ? value[0].toUpperCase() + value.slice(1)
    : '';
}

function recordId(record) {
  return record?._id ?? record?.id;
}

function formatDate(value, t) {
  if (!value) return t('common.notSpecified', 'Not specified');
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return t('common.notSpecified', 'Not specified');
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

function counterpartFor(hiring, role, t) {
  if (role === 'employer') {
    const worker = hiring.workerId;
    return {
      label: t('hirings.worker', 'Worker'),
      name: worker?.userId?.name ?? worker?.displayName ?? worker?.name ?? t('hirings.worker', 'Worker'),
      detail: worker?.occupation,
    };
  }

  const employer = hiring.employerId;
  return {
    label: t('hirings.employer', 'Employer'),
    name: employer?.displayName
      ?? employer?.companyName
      ?? employer?.name
      ?? t('hirings.employer', 'Employer'),
    detail: employer?.businessCategory,
  };
}

function ConfirmationDialog({
  isOpen,
  title,
  message,
  confirmLabel,
  variant = 'primary',
  isLoading,
  onConfirm,
  onCancel,
}) {
  const { t } = useLanguage();
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end justify-center bg-[#103b31]/55 p-3 sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isLoading) onCancel();
      }}
    >
      <section
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-md rounded-2xl border border-[#e3ebe5] bg-white p-5 shadow-2xl sm:p-7"
      >
        <h2 className="m-0 text-lg font-bold tracking-tight text-[#18372e]">{title}</h2>
        <p className="mt-2 text-sm leading-6 text-[#71817a]">{message}</p>
        <div className="profile-form-actions mt-5">
          <button
            type="button"
            className="profile-secondary-button"
            onClick={onCancel}
            disabled={isLoading}
          >
            {t('hirings.cancel', 'Cancel')}
          </button>
          <button
            type="button"
            className={variant === 'danger' ? 'job-close-button' : 'submit-button'}
            onClick={onConfirm}
            disabled={isLoading}
          >
            {isLoading ? t('common.pleaseWait', 'Please wait…') : confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}

export function HiringCard({
  hiring,
  role,
  onViewDetails,
  onRespond,
  onStatusChange,
  onMarkCompleted,
  isActionLoading = false,
}) {
  const { t } = useLanguage();
  const [confirmation, setConfirmation] = useState(null);
  const status = normalizedStatus(hiring?.status);
  const hiringId = recordId(hiring);
  const counterpart = counterpartFor(hiring, role, t);
  const isTerminal = TERMINAL_STATUSES.has(status);

  useEffect(() => {
    if (!confirmation || isActionLoading) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape') setConfirmation(null);
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [confirmation, isActionLoading]);

  function requestResponse(decision) {
    setConfirmation({
      confirmLabel: decision === 'Accepted'
        ? t('hirings.acceptOfferConfirm', 'Accept offer')
        : t('hirings.rejectOfferConfirm', 'Reject offer'),
      message: decision === 'Accepted'
        ? t('hirings.acceptOfferQuestion', 'Accept the hiring offer for {{title}}?').replace('{{title}}', hiring.title)
        : t('hirings.rejectOfferQuestion', 'Reject the hiring offer for {{title}}?').replace('{{title}}', hiring.title),
      title: decision === 'Accepted'
        ? t('hirings.acceptTitle', 'Accept this offer?')
        : t('hirings.rejectTitle', 'Reject this offer?'),
      variant: decision === 'Accepted' ? 'primary' : 'danger',
      onConfirm: () => {
        setConfirmation(null);
        onRespond?.(hiringId, decision);
      },
    });
  }

  function requestStatusChange(nextStatus) {
    const isCancellation = nextStatus === 'Cancelled';
    setConfirmation({
      confirmLabel: isCancellation
        ? t('hirings.cancelHiring', 'Cancel hiring')
        : nextStatus === 'Active'
          ? t('hirings.markActive', 'Mark active')
          : t('hirings.markCompleted', 'Mark completed'),
      message: isCancellation
        ? t('hirings.cancelAgreementQuestion', 'Cancel the hiring agreement for {{title}}?').replace('{{title}}', hiring.title)
        : t('hirings.updateStatusQuestion', 'Change the hiring status to {{status}}?')
          .replace('{{status}}', t(`status.${nextStatus.toLowerCase()}`, nextStatus)),
      title: isCancellation
        ? t('hirings.cancelTitle', 'Cancel this hiring?')
        : t('hirings.updateTitle', 'Update hiring status?'),
      variant: isCancellation ? 'danger' : 'primary',
      onConfirm: () => {
        setConfirmation(null);
        onStatusChange?.(hiringId, nextStatus);
      },
    });
  }

  const canRespond =
    role === 'worker'
    && status === 'Pending'
    && !isTerminal
    && !hiring.currentOfferId;
  const canMarkActive = role === 'employer' && status === 'Accepted';
  const canMarkCompleted = role === 'worker'
    && status === 'Active'
    && hiring.serviceStatus === 'IN_PROGRESS'
    && hiring.advancePaid === true;
  const canCancel =
    (role === 'employer' && ['Pending', 'Accepted', 'Active'].includes(status))
    || (role === 'worker' && ['Accepted', 'Active'].includes(status));

  return (
    <>
      <article className="job-card employer-job-card">
        <div className="job-card-heading">
          <div>
            <p className="form-eyebrow">{t('hirings.agreementTitle', 'Hiring agreement')}</p>
            <h2>{hiring.title || t('hirings.untitledAgreement', 'Untitled hiring agreement')}</h2>
          </div>
          <HiringStatusBadge status={hiring.status} />
        </div>

        <p className="job-card-description">
          {counterpart.label}: {counterpart.name}
          {counterpart.detail ? ` · ${counterpart.detail}` : ''}
        </p>
        {hiring.serviceStatus && hiring.serviceStatus !== 'NOT_STARTED' && (
          <p className="m-0 mt-2 text-sm font-medium text-[#52675d]" role="status">
            {t('hirings.serviceStatusLabel', 'Service status')}: {t(
              `hirings.serviceStatus.${hiring.serviceStatus.toLowerCase()}`,
              hiring.serviceStatus.replace(/_/g, ' ').toLowerCase(),
            )}
          </p>
        )}

        <div className="job-card-meta">
          <span>{formatCompensation(hiring.compensationAmount, hiring.compensationType)}</span>
          <span><Clock3 size={15} aria-hidden="true" /> {hiring.workDuration || t('hirings.durationNotSpecified', 'Duration not specified')}</span>
          <span><CalendarDays size={15} aria-hidden="true" /> {t('jobs.workStarts', 'Starts')} {formatDate(hiring.startDate, t)}</span>
          <span><CalendarDays size={15} aria-hidden="true" /> {t('jobs.workEnds', 'Ends')} {formatDate(hiring.endDate, t)}</span>
        </div>

        <div className="employer-job-actions">
          <button
            className="profile-secondary-button"
            type="button"
            onClick={() => onViewDetails?.(hiring)}
          >
            <Eye size={16} aria-hidden="true" /> {t('hirings.details', 'View details')}
          </button>
          {!isTerminal && (
            <StartChatLink contextType="hiring" contextId={hiringId} />
          )}

          {canRespond && (
            <>
              <button
                className="submit-button min-w-[145px] px-4"
                type="button"
                disabled={isActionLoading || !onRespond}
                onClick={() => requestResponse('Accepted')}
              >
                <Check size={16} aria-hidden="true" /> {t('hirings.acceptOfferConfirm', 'Accept offer')}
              </button>
              <button
                className="job-close-button"
                type="button"
                disabled={isActionLoading || !onRespond}
                onClick={() => requestResponse('Rejected')}
              >
                <X size={16} aria-hidden="true" /> {t('hirings.rejectOfferConfirm', 'Reject offer')}
              </button>
            </>
          )}

          {canMarkActive && (
            <button
              className="profile-secondary-button"
              type="button"
              disabled={isActionLoading || !onStatusChange}
              onClick={() => requestStatusChange('Active')}
            >
              {t('hirings.markActive', 'Mark active')}
            </button>
          )}
          {canMarkCompleted && (
            <button
              className="profile-secondary-button"
              type="button"
              disabled={isActionLoading || !onMarkCompleted}
              onClick={() => setConfirmation({
                confirmLabel: t('hirings.markServiceCompleted', 'Mark as Completed'),
                message: t(
                  'hirings.markServiceCompletedQuestion',
                  'Mark this service as completed and send it to the employer for confirmation?',
                ),
                title: t('hirings.markServiceCompletedTitle', 'Submit completed service?'),
                onConfirm: () => {
                  setConfirmation(null);
                  onMarkCompleted?.(hiringId);
                },
              })}
            >
              {t('hirings.markServiceCompleted', 'Mark as Completed')}
            </button>
          )}
          {canCancel && !isTerminal && (
            <button
              className="job-close-button"
              type="button"
              disabled={isActionLoading || !onStatusChange}
              onClick={() => requestStatusChange('Cancelled')}
            >
              {t('hirings.cancel', 'Cancel')}
            </button>
          )}
        </div>
      </article>

      <ConfirmationDialog
        isOpen={Boolean(confirmation)}
        title={confirmation?.title}
        message={confirmation?.message}
        confirmLabel={confirmation?.confirmLabel}
        variant={confirmation?.variant}
        isLoading={isActionLoading}
        onConfirm={confirmation?.onConfirm}
        onCancel={() => setConfirmation(null)}
      />
    </>
  );
}
