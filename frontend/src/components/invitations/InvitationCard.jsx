import { CalendarDays, BriefcaseBusiness, UserRound } from 'lucide-react';

function normalizeStatus(status) {
  return typeof status === 'string' ? status.trim().toLowerCase() : '';
}

function formatDate(value) {
  if (!value) return 'Date unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

function workerName(worker) {
  return worker?.userId?.name
    ?? worker?.displayName
    ?? worker?.name
    ?? 'Worker';
}

function statusClass(status) {
  return {
    pending: 'border-amber-200 bg-amber-50 text-amber-800',
    accepted: 'border-blue-200 bg-blue-50 text-blue-800',
    rejected: 'border-red-200 bg-red-50 text-red-800',
    cancelled: 'border-slate-200 bg-slate-50 text-slate-700',
  }[status] ?? 'border-slate-200 bg-slate-50 text-slate-700';
}

export function InvitationCard({
  invitation,
  role = 'employer',
  onInitiateHiring,
  hasHiring = false,
}) {
  const status = normalizeStatus(invitation?.status);
  const worker = invitation?.workerProfile ?? {};
  const requirement = invitation?.requirement ?? {};
  const invitationId = invitation?._id ?? invitation?.id;

  return (
    <article className="job-card employer-job-card">
      <div className="job-card-heading">
        <div>
          <p className="form-eyebrow">{worker.occupation || 'Worker invitation'}</p>
          <h2>{workerName(worker)}</h2>
        </div>
        <span className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize ${statusClass(status)}`}>
          {status || 'unknown'}
        </span>
      </div>

      <p className="job-card-description">
        {requirement.title || 'Job requirement'}
        {requirement.occupation ? ` · ${requirement.occupation}` : ''}
      </p>

      {invitation?.message && (
        <p className="m-0 mt-3 whitespace-pre-wrap text-sm leading-6 text-[#53675d]">
          {invitation.message}
        </p>
      )}

      <div className="job-card-meta">
        <span><UserRound size={15} aria-hidden="true" /> {worker.occupation || 'Occupation not specified'}</span>
        <span><BriefcaseBusiness size={15} aria-hidden="true" /> {requirement.workType?.replaceAll('_', ' ') || 'Service'}</span>
        <span><CalendarDays size={15} aria-hidden="true" /> Sent {formatDate(invitation?.createdAt)}</span>
      </div>

      {role === 'employer' && status === 'accepted' && (
        <div className="employer-job-actions">
          {!hasHiring ? (
            <button
              className="submit-button min-w-[170px] px-4"
              type="button"
              onClick={() => onInitiateHiring?.(invitation)}
              disabled={!onInitiateHiring}
            >
              Initiate hiring
            </button>
          ) : (
            <p className="m-0 text-sm font-semibold text-[#176345]" role="status">
              Hiring offer already created
            </p>
          )}
        </div>
      )}
      <span className="sr-only">Invitation {invitationId}</span>
    </article>
  );
}
