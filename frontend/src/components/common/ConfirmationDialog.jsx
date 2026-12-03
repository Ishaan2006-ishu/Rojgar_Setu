import { useEffect, useId, useRef } from 'react';
import { CircleHelp, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useLanguage } from '../../i18n/useLanguage.js';

export default function ConfirmationDialog({
  isOpen,
  title,
  message,
  confirmLabel,
  cancelLabel,
  variant = 'primary',
  isLoading = false,
  onConfirm,
  onCancel,
}) {
  const { t } = useLanguage();
  const cancelButtonRef = useRef(null);
  const previouslyFocusedRef = useRef(null);
  const titleId = useId();
  const messageId = useId();
  const isDanger = variant === 'danger';

  useEffect(() => {
    if (!isOpen) return undefined;

    previouslyFocusedRef.current = document.activeElement;
    cancelButtonRef.current?.focus();

    return () => {
      previouslyFocusedRef.current?.focus?.();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !isLoading) {
        event.preventDefault();
        onCancel();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, onCancel]);

  if (!isOpen) return null;

  const Icon = isDanger ? TriangleAlert : CircleHelp;
  const confirmButtonClass = isDanger
    ? 'bg-[#8d352d] shadow-[0_7px_15px_rgba(141,53,45,0.16)] hover:bg-[#742a24] focus-visible:outline-[#8d352d]'
    : 'bg-[#176345] shadow-[0_7px_15px_rgba(23,99,69,0.16)] hover:bg-[#124e37] focus-visible:outline-[#176345]';

  function cancelFromBackdrop(event) {
    if (event.target === event.currentTarget && !isLoading) onCancel();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#103b31]/55 p-4"
      onMouseDown={cancelFromBackdrop}
    >
      <section
        aria-labelledby={titleId}
        aria-describedby={messageId}
        aria-modal="true"
        className="my-auto w-full max-w-lg rounded-2xl border border-[#dce5df] bg-white p-6 shadow-2xl sm:p-8"
        role="dialog"
      >
        <div className="flex items-start gap-4">
          <span
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${
              isDanger ? 'bg-[#fff0ed] text-[#8d352d]' : 'bg-[#eaf5ee] text-[#176345]'
            }`}
          >
            <Icon aria-hidden="true" className="h-5 w-5" />
          </span>
          <div className="min-w-0 pt-0.5">
            <h2 id={titleId} className="m-0 text-lg font-semibold tracking-tight text-[#18372e]">
              {title}
            </h2>
            <p id={messageId} className="mb-0 mt-2 text-sm leading-6 text-[#71817a]">
              {message}
            </p>
          </div>
        </div>
        <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            ref={cancelButtonRef}
            className="min-h-11 rounded-lg border border-[#dce5df] bg-white px-4 text-sm font-semibold text-[#365248] transition-colors hover:bg-[#f5f8f6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#458568] disabled:cursor-wait disabled:opacity-70"
            type="button"
            onClick={onCancel}
            disabled={isLoading}
          >
            {cancelLabel ?? t('common.cancel', 'Cancel')}
          </button>
          <button
            className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-wait disabled:opacity-70 ${confirmButtonClass}`}
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            aria-busy={isLoading}
          >
            {isLoading && <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />}
            {confirmLabel ?? t('common.confirm', 'Confirm')}
          </button>
        </div>
      </section>
    </div>
  );
}
