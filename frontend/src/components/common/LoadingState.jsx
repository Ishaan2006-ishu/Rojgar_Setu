import { LoaderCircle } from 'lucide-react';
import { useLanguage } from '../../i18n/useLanguage.js';

export default function LoadingState({ message }) {
  const { t } = useLanguage();
  const loadingMessage = message ?? t('states.defaultLoading', 'Loading...');

  return (
    <div
      className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-2xl border border-[#e3ebe5] bg-white p-8 text-center shadow-sm"
      role="status"
      aria-live="polite"
    >
      <LoaderCircle
        aria-hidden="true"
        className="h-7 w-7 animate-spin text-[#176345] motion-reduce:animate-none"
      />
      <p className="m-0 text-sm font-medium text-[#53675d]">{loadingMessage}</p>
    </div>
  );
}
