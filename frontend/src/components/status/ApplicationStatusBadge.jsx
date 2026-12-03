import { APPLICATION_STATUS } from '../../services/applications.js';
import { useLanguage } from '../../i18n/useLanguage.js';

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
  const { t } = useLanguage();
  const statusKey = String(status ?? 'unknown')
    .trim()
    .toLowerCase()
    .replace(/[_\s]+(.)?/g, (_, character) => character ? character.toUpperCase() : '');
  const label = t(`status.${statusKey}`, statusLabel(status));

  return (
    <span
      aria-label={`${t('status.applicationLabel', 'Application status')}: ${label}`}
      className={`inline-flex min-h-7 min-w-0 max-w-[45%] flex-none items-center justify-center rounded-full border px-2.5 py-1 text-center text-[11px] font-bold leading-tight whitespace-normal ${statusStyles[status] ?? 'border-[#dce5df] bg-[#f5f8f6] text-[#53675d]'}`}
    >
      {label}
    </span>
  );
}
