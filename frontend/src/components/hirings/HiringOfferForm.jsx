import { useEffect, useState } from 'react';
import { LoaderCircle, X } from 'lucide-react';
import { getApiErrorMessage } from '../../api/auth.js';
import { useAuth } from '../../auth/useAuth.js';
import { COMPENSATION_TYPES, createHiring } from '../../services/hirings.js';

function emptyForm(defaultTitle = '') {
  return {
    title: defaultTitle,
    compensationAmount: '',
    compensationType: '',
    workDuration: '',
    workingHours: '',
    weeklyOff: '',
    startDate: '',
    endDate: '',
    terms: '',
  };
}

function validateForm(form, workerId, applicationId, invitationId) {
  if (!workerId) return 'Select a worker before creating a hiring offer.';
  if (!applicationId && !invitationId) {
    return 'A hiring offer must be linked to an accepted application or invitation.';
  }
  if (!form.title.trim()) return 'Enter a job or service title.';

  const amount = Number(form.compensationAmount);
  if (
    form.compensationAmount === ''
    || !Number.isFinite(amount)
    || amount <= 0
  ) {
    return 'Compensation amount must be greater than 0.';
  }
  if (!COMPENSATION_TYPES.includes(form.compensationType)) {
    return 'Choose a compensation type.';
  }
  if (!form.workDuration.trim()) return 'Enter the job duration.';
  if (!form.workingHours.trim()) return 'Enter the working hours.';
  if (!form.weeklyOff.trim()) return 'Enter the weekly off.';
  if (!form.startDate || Number.isNaN(new Date(form.startDate).getTime())) {
    return 'Choose a valid start date.';
  }
  if (
    form.endDate
    && (
      Number.isNaN(new Date(form.endDate).getTime())
      || form.endDate < form.startDate
    )
  ) {
    return 'End date must be on or after the start date.';
  }
  return '';
}

function backendErrorMessage(error) {
  const details = error.response?.data?.error?.details;
  if (Array.isArray(details) && details.length) {
    return `${getApiErrorMessage(error)} ${details
      .map(({ field, message }) => `${field}: ${message}`)
      .join(' ')}`;
  }
  return getApiErrorMessage(error);
}

export function HiringOfferForm({
  isOpen,
  worker,
  defaultTitle = '',
  ...props
}) {
  if (!isOpen) return null;
  const workerId = worker?.id ?? worker?._id;
  return (
    <HiringOfferDialog
      key={`${workerId ?? ''}:${defaultTitle}`}
      {...props}
      worker={worker}
      defaultTitle={defaultTitle}
    />
  );
}

function HiringOfferDialog({
  onClose,
  worker,
  jobId,
  applicationId,
  invitationId,
  defaultTitle = '',
  onSuccess,
}) {
  const { token } = useAuth();
  const [form, setForm] = useState(() => emptyForm(defaultTitle));
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const workerId = worker?.id ?? worker?._id;

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !isSubmitting) onClose();
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSubmitting, onClose]);

  const workerName = worker?.displayName ?? worker?.name ?? 'the selected worker';

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const validationMessage = validateForm(form, workerId, applicationId, invitationId);
    if (validationMessage) {
      setError(validationMessage);
      return;
    }

    const payload = {
      title: form.title.trim(),
      workerId: String(workerId),
      ...(jobId && { jobId }),
      ...(applicationId && { applicationId }),
      ...(invitationId && { invitationId }),
      compensationAmount: Number(form.compensationAmount),
      compensationType: form.compensationType,
      ...(form.workDuration.trim() && { workDuration: form.workDuration.trim() }),
      workingHours: form.workingHours.trim(),
      weeklyOff: form.weeklyOff.trim(),
      startDate: form.startDate,
      ...(form.endDate && { endDate: form.endDate }),
      ...(form.terms.trim() && { terms: form.terms.trim() }),
    };

    setIsSubmitting(true);
    let createdHiring;
    try {
      createdHiring = await createHiring(token, payload);
    } catch (requestError) {
      setError(backendErrorMessage(requestError));
      setIsSubmitting(false);
      return;
    }

    setIsSubmitting(false);
    onSuccess?.(createdHiring);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-[#103b31]/55 p-2 sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="hiring-offer-title"
        aria-describedby="hiring-offer-description"
        className="max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#e3ebe5] bg-white p-5 shadow-2xl sm:max-h-[90vh] sm:p-8"
      >
        <form className="job-form" onSubmit={handleSubmit} noValidate>
          <header className="flex items-start justify-between gap-4">
            <div>
              <p className="form-eyebrow">Hiring offer</p>
              <h2 id="hiring-offer-title" className="m-0 text-xl font-bold tracking-tight text-[#18372e] sm:text-2xl">
                Create offer for {workerName}
              </h2>
              <p id="hiring-offer-description" className="mt-2 text-sm leading-6 text-[#71817a]">
                Set the terms for this work agreement.
              </p>
            </div>
            <button
              type="button"
              aria-label="Close hiring offer form"
              className="profile-secondary-button !w-10 !min-w-10 !px-0"
              disabled={isSubmitting}
              onClick={onClose}
            >
              <X size={18} />
            </button>
          </header>

          {error && <div className="form-alert" role="alert">{error}</div>}

          <div className="profile-field-grid">
            <label className="profile-field col-span-full" htmlFor="hiring-title">
              <span>Job / Service Title</span>
              <input
                id="hiring-title"
                name="title"
                value={form.title}
                onChange={handleChange}
                autoFocus
                required
              />
            </label>

            <label className="profile-field" htmlFor="hiring-amount">
              <span>Compensation Amount</span>
              <input
                id="hiring-amount"
                name="compensationAmount"
                type="number"
                min="0.01"
                step="any"
                value={form.compensationAmount}
                onChange={handleChange}
                required
              />
            </label>

            <label className="profile-field" htmlFor="hiring-compensation-type">
              <span>Compensation Type</span>
              <select
                id="hiring-compensation-type"
                name="compensationType"
                value={form.compensationType}
                onChange={handleChange}
                required
              >
                <option value="" disabled>Select a type</option>
                {COMPENSATION_TYPES.map((type) => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </label>

            <label className="profile-field" htmlFor="hiring-work-duration">
              <span>Job Duration</span>
              <input
                id="hiring-work-duration"
                name="workDuration"
                value={form.workDuration}
                onChange={handleChange}
                placeholder="e.g. 2 weeks, 3 months"
                required
              />
            </label>

            <label className="profile-field" htmlFor="hiring-working-hours">
              <span>Working Hours</span>
              <input
                id="hiring-working-hours"
                name="workingHours"
                value={form.workingHours}
                onChange={handleChange}
                placeholder="e.g. 9 AM - 5 PM"
                required
              />
            </label>

            <label className="profile-field" htmlFor="hiring-weekly-off">
              <span>Weekly Off</span>
              <input
                id="hiring-weekly-off"
                name="weeklyOff"
                value={form.weeklyOff}
                onChange={handleChange}
                placeholder="e.g. Sunday"
                required
              />
            </label>

            <label className="profile-field" htmlFor="hiring-start-date">
              <span>Start Date</span>
              <input
                id="hiring-start-date"
                name="startDate"
                type="date"
                value={form.startDate}
                onChange={handleChange}
                required
              />
            </label>

            <label className="profile-field" htmlFor="hiring-end-date">
              <span>End Date <small>(optional)</small></span>
              <input
                id="hiring-end-date"
                name="endDate"
                type="date"
                min={form.startDate || undefined}
                value={form.endDate}
                onChange={handleChange}
              />
            </label>

            <label className="profile-field col-span-full" htmlFor="hiring-terms">
              <span>Additional Terms <small>(optional)</small></span>
              <textarea
                id="hiring-terms"
                name="terms"
                rows="4"
                value={form.terms}
                onChange={handleChange}
              />
            </label>
          </div>

          <div className="profile-form-actions">
            <button
              className="profile-secondary-button"
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button className="submit-button" type="submit" disabled={isSubmitting}>
              {isSubmitting && <LoaderCircle className="job-spinner" size={17} />}
              {isSubmitting ? 'Creating offer…' : 'Create hiring offer'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
