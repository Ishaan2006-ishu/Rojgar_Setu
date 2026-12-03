import { useState } from 'react';
import { getApiErrorMessage } from '../../api/auth.js';
import { useLanguage } from '../../i18n/useLanguage.js';
import {
  confirmServiceCompletion,
  reportServiceProblem,
} from '../../services/hirings.js';
import { formatCompensation } from '../../services/hirings.js';

function formatDate(value, t) {
  if (!value) return t('hirings.notSpecified', 'Not specified');
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? t('hirings.notSpecified', 'Not specified')
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function EmployerWorkVerification({ hiring, role, token, onUpdated }) {
  const { t } = useLanguage();
  const [isReportingProblem, setIsReportingProblem] = useState(false);
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  if (!hiring?.serviceStatus || hiring.serviceStatus === 'NOT_STARTED') return null;

  const canReview = role === 'employer'
    && hiring.serviceStatus === 'AWAITING_EMPLOYER_CONFIRMATION';
  const isDisputed = hiring.serviceStatus === 'DISPUTED';

  async function submit(action) {
    setError('');
    setMessage('');
    setIsSubmitting(true);
    try {
      if (action === 'confirm') {
        await confirmServiceCompletion(token, hiring._id ?? hiring.id);
        setMessage(t('hirings.workConfirmed', 'Work completion confirmed.'));
      } else {
        await reportServiceProblem(token, hiring._id ?? hiring.id, description);
        setMessage(t('hirings.problemReported', 'Problem reported. Final payment is disabled.'));
        setDescription('');
        setIsReportingProblem(false);
      }
      await onUpdated?.();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="mt-4 rounded-xl border border-[#e5ece7] p-4 sm:p-5">
      <h3 className="m-0 text-sm font-bold text-[#244238]">
        {t('hirings.workVerification', 'Service completion')}
      </h3>
      <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-[#71817a]">
            {t('hirings.serviceStatusLabel', 'Service status')}
          </dt>
          <dd className="mt-1 text-[#28443a]">
            {t(
              `hirings.serviceStatus.${hiring.serviceStatus.toLowerCase()}`,
              hiring.serviceStatus.replace(/_/g, ' ').toLowerCase(),
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-[#71817a]">
            {t('hirings.actualCompletionDate', 'Worker completion date')}
          </dt>
          <dd className="mt-1 text-[#28443a]">{formatDate(hiring.completedAt, t)}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-[#71817a]">
            {t('hirings.finalizedAmount', 'Finalized hiring amount')}
          </dt>
          <dd className="mt-1 text-[#28443a]">
            {formatCompensation(hiring.finalAgreedAmount, hiring.finalCompensationType)}
          </dd>
        </div>
        {hiring.employerConfirmedAt && (
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-[#71817a]">
              {t('hirings.employerConfirmedAt', 'Employer confirmed')}
            </dt>
            <dd className="mt-1 text-[#28443a]">{formatDate(hiring.employerConfirmedAt, t)}</dd>
          </div>
        )}
      </dl>

      {isDisputed && hiring.disputeDescription && (
        <p className="mt-3 rounded-lg bg-[#fff7f5] p-3 text-sm text-[#8d352d]">
          {t('hirings.reportedProblem', 'Reported problem')}: {hiring.disputeDescription}
        </p>
      )}
      {canReview && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            className="submit-button"
            disabled={isSubmitting}
            onClick={() => submit('confirm')}
          >
            {isSubmitting
              ? t('common.pleaseWait', 'Please wait…')
              : t('hirings.confirmWorkCompleted', 'Confirm Work Completed')}
          </button>
          <button
            type="button"
            className="job-close-button"
            disabled={isSubmitting}
            onClick={() => {
              setError('');
              setIsReportingProblem(true);
            }}
          >
            {t('hirings.reportProblem', 'Report a Problem')}
          </button>
        </div>
      )}
      {canReview && isReportingProblem && (
        <form
          className="mt-4 grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            submit('report');
          }}
        >
          <label className="profile-field" htmlFor="service-problem-description">
            <span>{t('hirings.problemDescription', 'Describe the problem')}</span>
            <textarea
              id="service-problem-description"
              maxLength={2000}
              required
              rows={4}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="job-close-button" disabled={isSubmitting}>
              {isSubmitting
                ? t('common.pleaseWait', 'Please wait…')
                : t('hirings.submitProblem', 'Submit problem')}
            </button>
            <button
              type="button"
              className="profile-secondary-button"
              disabled={isSubmitting}
              onClick={() => setIsReportingProblem(false)}
            >
              {t('common.cancel', 'Cancel')}
            </button>
          </div>
        </form>
      )}
      {message && <p className="mt-3 text-sm text-[#176345]" role="status">{message}</p>}
      {error && <p className="mt-3 text-sm text-[#9b3434]" role="alert">{error}</p>}
    </section>
  );
}
