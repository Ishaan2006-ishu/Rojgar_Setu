import { APPLICATION_STATUS } from '../../services/applications.js';

const statusStyles = {
  [APPLICATION_STATUS.PENDING]: 'border-[#ead9a6] bg-[#fff5d8] text-[#76500d]',
  [APPLICATION_STATUS.ACCEPTED]: 'border-[#b8dfc7] bg-[#f3fbf5] text-[#246340]',
  [APPLICATION_STATUS.REJECTED]: 'border-[#f1c8c0] bg-[#fff7f5] text-[#8d352d]',
  [APPLICATION_STATUS.WITHDRAWN]: 'border-[#dce5df] bg-[#f5f8f6] text-[#53675d]',
};

function statusLabel(status) {
  const value = String(status ?? 'unknown').replace(/_/g, ' ');
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export default function ApplicationStatusBadge({ status }) {
  const label = statusLabel(status);

  return (
    <span
      aria-label={`Application status: ${label}`}
      className={`inline-flex min-h-7 flex-none items-center rounded-full border px-2.5 py-1 text-[11px] font-bold leading-none ${statusStyles[status] ?? 'border-[#dce5df] bg-[#f5f8f6] text-[#53675d]'}`}
    >
      {label}
    </span>
  );
}
