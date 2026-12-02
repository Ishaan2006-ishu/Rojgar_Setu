const STATUS_STYLES = Object.freeze({
  pending: {
    label: 'Pending',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  accepted: {
    label: 'Accepted',
    className: 'border-blue-200 bg-blue-50 text-blue-800',
  },
  rejected: {
    label: 'Rejected',
    className: 'border-red-200 bg-red-50 text-red-800',
  },
  active: {
    label: 'Active',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  completed: {
    label: 'Completed',
    className: 'border-indigo-200 bg-indigo-50 text-indigo-800',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'border-gray-200 bg-gray-100 text-gray-700',
  },
});

const FALLBACK_STATUS = {
  label: 'Unknown',
  className: 'border-gray-200 bg-gray-100 text-gray-700',
};

export function HiringStatusBadge({ status }) {
  const normalizedStatus = typeof status === 'string' ? status.trim().toLowerCase() : '';
  const badge = STATUS_STYLES[normalizedStatus] ?? FALLBACK_STATUS;

  return (
    <span
      role="status"
      aria-label={`Hiring status: ${badge.label}`}
      className={`inline-flex min-h-[27px] flex-none items-center rounded-full border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap ${badge.className}`}
    >
      {badge.label}
    </span>
  );
}
