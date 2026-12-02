import { useEffect, useState } from 'react';
import {
  CalendarDays,
  Check,
  Clock3,
  Eye,
  X,
} from 'lucide-react';
import { formatCompensation } from '../../services/hirings.js';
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

function formatDate(value) {
  if (!value) return 'Not specified';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not specified';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

function counterpartFor(hiring, role) {
  if (role === 'employer') {
    const worker = hiring.workerId;
    return {
      label: 'Worker',
      name: worker?.userId?.name ?? worker?.displayName ?? worker?.name ?? 'Worker',
      detail: worker?.occupation,
    };
  }

  const employer = hiring.employerId;
  return {
    label: 'Employer',
    name: employer?.displayName
      ?? employer?.companyName
      ?? employer?.name
      ?? 'Employer',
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
            Cancel
          </button>
          <button
            type="button"
            className={variant === 'danger' ? 'job-close-button' : 'submit-button'}
            onClick={onConfirm}
            disabled={isLoading}
          >
            {isLoading ? 'Please wait…' : confirmLabel}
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
  isActionLoading = false,
}) {
  const [confirmation, setConfirmation] = useState(null);
  const status = normalizedStatus(hiring?.status);
  const hiringId = recordId(hiring);
  const counterpart = counterpartFor(hiring, role);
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
      confirmLabel: decision === 'Accepted' ? 'Accept offer' : 'Reject offer',
      message: decision === 'Accepted'
        ? `Accept the hiring offer for ${hiring.title}?`
        : `Reject the hiring offer for ${hiring.title}?`,
      title: decision === 'Accepted' ? 'Accept this offer?' : 'Reject this offer?',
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
      confirmLabel: isCancellation ? 'Cancel hiring' : `Mark ${nextStatus.toLowerCase()}`,
      message: isCancellation
        ? `Cancel the hiring agreement for ${hiring.title}?`
        : `Change the hiring status to ${nextStatus}?`,
      title: isCancellation ? 'Cancel this hiring?' : 'Update hiring status?',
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
  const canMarkCompleted = role === 'employer' && status === 'Active';
  const canCancel =
    (role === 'employer' && ['Pending', 'Accepted', 'Active'].includes(status))
    || (role === 'worker' && ['Accepted', 'Active'].includes(status));

  return (
    <>
      <article className="job-card employer-job-card">
        <div className="job-card-heading">
          <div>
            <p className="form-eyebrow">Hiring agreement</p>
            <h2>{hiring.title || 'Untitled hiring agreement'}</h2>
          </div>
          <HiringStatusBadge status={hiring.status} />
        </div>

        <p className="job-card-description">
          {counterpart.label}: {counterpart.name}
          {counterpart.detail ? ` · ${counterpart.detail}` : ''}
        </p>

        <div className="job-card-meta">
          <span>{formatCompensation(hiring.compensationAmount, hiring.compensationType)}</span>
          <span><Clock3 size={15} aria-hidden="true" /> {hiring.workDuration || 'Duration not specified'}</span>
          <span><CalendarDays size={15} aria-hidden="true" /> Starts {formatDate(hiring.startDate)}</span>
          <span><CalendarDays size={15} aria-hidden="true" /> Ends {formatDate(hiring.endDate)}</span>
        </div>

        <div className="employer-job-actions">
          <button
            className="profile-secondary-button"
            type="button"
            onClick={() => onViewDetails?.(hiring)}
          >
            <Eye size={16} aria-hidden="true" /> View details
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
                <Check size={16} aria-hidden="true" /> Accept offer
              </button>
              <button
                className="job-close-button"
                type="button"
                disabled={isActionLoading || !onRespond}
                onClick={() => requestResponse('Rejected')}
              >
                <X size={16} aria-hidden="true" /> Reject offer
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
              Mark active
            </button>
          )}
          {canMarkCompleted && (
            <button
              className="profile-secondary-button"
              type="button"
              disabled={isActionLoading || !onStatusChange}
              onClick={() => requestStatusChange('Completed')}
            >
              Mark completed
            </button>
          )}
          {canCancel && !isTerminal && (
            <button
              className="job-close-button"
              type="button"
              disabled={isActionLoading || !onStatusChange}
              onClick={() => requestStatusChange('Cancelled')}
            >
              Cancel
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
