import { CalendarDays, Check, Clock3, UserRound, X } from 'lucide-react';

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
    withdrawn: 'border-slate-200 bg-slate-50 text-slate-700',
  }[status] ?? 'border-slate-200 bg-slate-50 text-slate-700';
}

export function ApplicationCard({
  application,
  role = 'employer',
  onStatusChange,
  onWithdraw,
  onInitiateHiring,
  hasHiring = false,
  isActionLoading = false,
}) {
  const status = normalizeStatus(application?.status);
  const worker = application?.worker ?? {};
  const requirement = application?.requirement ?? {};
  const applicationId = application?._id ?? application?.id;
  const workerView = role === 'worker';

  return (
    <article className="job-card employer-job-card">
      <div className="job-card-heading">
        <div>
          <p className="form-eyebrow">
            {workerView ? requirement.occupation || 'Submitted application' : worker.occupation || 'Applicant'}
          </p>
          <h2>{workerView ? requirement.title || 'Submitted application' : workerName(worker)}</h2>
        </div>
        <span className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize ${statusClass(status)}`}>
          {status || 'unknown'}
        </span>
      </div>

      <p className="job-card-description">
        {workerView
          ? application?.message || 'Your application has been submitted for this job.'
          : requirement.title || 'Job application'}
        {!workerView && worker.experienceYears !== undefined && ` · ${worker.experienceYears} years experience`}
      </p>

      {!workerView && application?.message && (
        <p className="m-0 mt-3 whitespace-pre-wrap text-sm leading-6 text-[#53675d]">
          {application.message}
        </p>
      )}

      <div className="job-card-meta">
        {workerView ? (
          <span><UserRound size={15} aria-hidden="true" /> {requirement.occupation || 'Occupation not specified'}</span>
        ) : (
          <span><UserRound size={15} aria-hidden="true" /> {worker.occupation || 'Occupation not specified'}</span>
        )}
        {!workerView && worker.experienceYears !== undefined && (
          <span><Clock3 size={15} aria-hidden="true" /> {worker.experienceYears} years experience</span>
        )}
        <span><CalendarDays size={15} aria-hidden="true" /> Applied {formatDate(application?.createdAt)}</span>
      </div>

      <div className="employer-job-actions">
        {workerView && status === 'pending' && (
          <button
            className="job-close-button"
            type="button"
            disabled={isActionLoading || !onWithdraw}
            onClick={() => onWithdraw(applicationId)}
          >
            Withdraw application
          </button>
        )}
        {!workerView && status === 'pending' && (
          <>
            <button
              className="submit-button min-w-[130px] px-4"
              type="button"
              disabled={isActionLoading || !onStatusChange}
              onClick={() => onStatusChange(applicationId, 'accepted')}
            >
              <Check size={16} aria-hidden="true" /> Accept
            </button>
            <button
              className="job-close-button"
              type="button"
              disabled={isActionLoading || !onStatusChange}
              onClick={() => onStatusChange(applicationId, 'rejected')}
            >
              <X size={16} aria-hidden="true" /> Reject
            </button>
          </>
        )}
        {!workerView && status === 'accepted' && !hasHiring && (
          <button
            className="submit-button min-w-[170px] px-4"
            type="button"
            disabled={isActionLoading || !onInitiateHiring}
            onClick={() => onInitiateHiring(application)}
          >
            Initiate hiring
          </button>
        )}
        {!workerView && status === 'accepted' && hasHiring && (
          <p className="m-0 text-sm font-semibold text-[#176345]" role="status">
            Hiring offer already created
          </p>
        )}
      </div>
    </article>
  );
}
