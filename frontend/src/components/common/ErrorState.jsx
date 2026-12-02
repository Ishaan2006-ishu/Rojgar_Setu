import { CircleAlert } from 'lucide-react';
import { useLanguage } from '../../i18n/useLanguage.js';

export default function ErrorState({ message, onRetry }) {
  const { t } = useLanguage();

  return (
    <div
      className="flex flex-col gap-4 rounded-2xl border border-[#f1c8c0] bg-[#fff7f5] p-5 text-[#8d352d] sm:flex-row sm:items-center sm:justify-between"
      role="alert"
    >
      <div className="flex min-w-0 items-start gap-3">
        <CircleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
        <p className="m-0 text-sm leading-6">{message}</p>
      </div>
      {onRetry && (
        <button
          className="min-h-10 shrink-0 rounded-lg border border-[#f1c8c0] bg-white px-4 text-sm font-semibold text-[#8d352d] transition-colors hover:bg-[#fff0ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8d352d]"
          type="button"
          onClick={onRetry}
        >
          {t('common.retry', 'Try again')}
        </button>
      )}
    </div>
  );
}
