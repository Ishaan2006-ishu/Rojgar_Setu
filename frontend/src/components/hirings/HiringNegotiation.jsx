import { useEffect, useState } from 'react';
import { getApiErrorMessage } from '../../api/auth.js';
import {
  COMPENSATION_TYPES,
  formatCompensation,
  getNegotiationHistory,
  respondToNegotiationOffer,
  submitCounteroffer,
} from '../../services/hirings.js';

function dateInputValue(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

function displayDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Not specified'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function formFromOffer(offer) {
  return {
    compensationAmount: String(offer.compensationAmount ?? ''),
    compensationType: offer.compensationType ?? '',
    workingHours: offer.workingHours ?? '',
    weeklyOff: offer.weeklyOff ?? '',
    jobDuration: offer.jobDuration ?? '',
    startDate: dateInputValue(offer.startDate),
    additionalTerms: offer.additionalTerms ?? '',
  };
}

export function HiringNegotiation({ hiring, role, token, onUpdated }) {
  const [history, setHistory] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [form, setForm] = useState({
    compensationAmount: '',
    compensationType: '',
    workingHours: '',
    weeklyOff: '',
    jobDuration: '',
    startDate: '',
    additionalTerms: '',
  });
  const hiringId = hiring?._id ?? hiring?.id;

  async function loadHistory() {
    setLoadError('');
    setIsLoading(true);
    try {
      const result = await getNegotiationHistory(token, hiringId);
      setHistory(result);
      const latest = result.offers?.[result.offers.length - 1];
      if (latest) setForm(formFromOffer(latest));
    } catch (error) {
      setLoadError(getApiErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    getNegotiationHistory(token, hiringId)
      .then((result) => {
        if (active) {
          setHistory(result);
          const latest = result.offers?.[result.offers.length - 1];
          if (latest) setForm(formFromOffer(latest));
          setLoadError('');
        }
      })
      .catch((error) => {
        if (active) setLoadError(getApiErrorMessage(error));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, [hiringId, token]);

  const offers = history?.offers ?? [];
  const latestOffer = offers[offers.length - 1];
  const canRespond = hiring.status === 'Pending'
    && latestOffer?.status === 'Pending'
    && latestOffer.proposedByRole !== role;

  async function processDecision(decision) {
    setActionError('');
    setIsSubmitting(true);
    try {
      await respondToNegotiationOffer(token, latestOffer._id, decision);
      await loadHistory();
      await onUpdated?.();
    } catch (error) {
      setActionError(getApiErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setActionError('');
    setIsSubmitting(true);
    try {
      await submitCounteroffer(token, hiringId, {
        ...form,
        compensationAmount: Number(form.compensationAmount),
      });
      await loadHistory();
      await onUpdated?.();
    } catch (error) {
      setActionError(getApiErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  return (
    <section className="mt-4 rounded-xl border border-[#e5ece7] p-4 sm:p-5">
      <h3 className="m-0 text-sm font-bold text-[#244238]">Negotiation history</h3>
      {isLoading && <p className="mt-3 text-sm text-[#71817a]" role="status">Loading offers…</p>}
      {loadError && (
        <div className="mt-3 text-sm text-[#9b3434]" role="alert">
          <p>{loadError}</p>
          <button type="button" className="profile-secondary-button" onClick={loadHistory}>
            Retry
          </button>
        </div>
      )}
      {!isLoading && !loadError && offers.length === 0 && (
        <p className="mt-3 text-sm text-[#71817a]">No negotiation offers are available.</p>
      )}
      <ol className="mt-4 space-y-3">
        {offers.map((offer, index) => (
          <li key={offer._id} className="rounded-lg border border-[#e5ece7] bg-[#fbfdfb] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="m-0 text-sm font-bold text-[#244238]">
                {offer.proposedBy?.name ?? (offer.proposedByRole === 'employer' ? 'Employer' : 'Worker')}
                {index === 0 ? ' · Initial offer' : ' · Counteroffer'}
              </p>
              <span className="rounded-full bg-[#eef4ef] px-2.5 py-1 text-xs font-semibold text-[#52665a]">
                {offer.status}
              </span>
            </div>
            <p className="mt-2 text-sm font-semibold text-[#176345]">
              {formatCompensation(offer.compensationAmount, offer.compensationType)}
            </p>
            <dl className="mt-3 grid grid-cols-1 gap-2 text-sm text-[#53675d] sm:grid-cols-2">
              <div><dt className="font-semibold">Working hours</dt><dd>{offer.workingHours || 'Not specified'}</dd></div>
              <div><dt className="font-semibold">Weekly off</dt><dd>{offer.weeklyOff || 'Not specified'}</dd></div>
              <div><dt className="font-semibold">Job duration</dt><dd>{offer.jobDuration || 'Not specified'}</dd></div>
              <div><dt className="font-semibold">Start date</dt><dd>{new Date(offer.startDate).toLocaleDateString()}</dd></div>
              <div className="sm:col-span-2"><dt className="font-semibold">Additional terms</dt><dd>{offer.additionalTerms || 'None'}</dd></div>
            </dl>
            <p className="mb-0 mt-3 text-xs text-[#71817a]">Proposed {displayDate(offer.createdAt)}</p>
          </li>
        ))}
      </ol>
      {canRespond && (
        <div className="mt-5 border-t border-[#e5ece7] pt-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="submit-button"
              disabled={isSubmitting}
              onClick={() => processDecision('Accept')}
            >
              Accept latest offer
            </button>
            <button
              type="button"
              className="job-close-button"
              disabled={isSubmitting}
              onClick={() => processDecision('Reject')}
            >
              Reject latest offer
            </button>
          </div>
          <form className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2" onSubmit={submit}>
            <h4 className="m-0 text-sm font-bold text-[#244238] sm:col-span-2">Send a counteroffer</h4>
            <label className="profile-field">
              Compensation amount
              <input
                name="compensationAmount"
                type="number"
                min="0.01"
                step="0.01"
                value={form.compensationAmount}
                onChange={updateField}
                required
              />
            </label>
            <label className="profile-field">
              Compensation type
              <select name="compensationType" value={form.compensationType} onChange={updateField} required>
                <option value="">Choose type</option>
                {COMPENSATION_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
            </label>
            <label className="profile-field">
              Working hours
              <input name="workingHours" value={form.workingHours} onChange={updateField} required />
            </label>
            <label className="profile-field">
              Weekly off
              <input name="weeklyOff" value={form.weeklyOff} onChange={updateField} required />
            </label>
            <label className="profile-field">
              Job duration
              <input name="jobDuration" value={form.jobDuration} onChange={updateField} required />
            </label>
            <label className="profile-field">
              Start date
              <input name="startDate" type="date" value={form.startDate} onChange={updateField} required />
            </label>
            <label className="profile-field sm:col-span-2">
              Additional terms
              <textarea name="additionalTerms" value={form.additionalTerms} onChange={updateField} rows="2" />
            </label>
            {actionError && <p className="m-0 text-sm text-[#9b3434] sm:col-span-2" role="alert">{actionError}</p>}
            <button type="submit" className="submit-button sm:col-span-2" disabled={isSubmitting}>
              {isSubmitting ? 'Sending…' : 'Submit counteroffer'}
            </button>
          </form>
        </div>
      )}
      {history?.agreementFinalized && (
        <p className="mt-4 rounded-lg bg-[#eaf6ed] p-3 text-sm font-semibold text-[#176345]">
          Final agreement: {formatCompensation(history.finalAgreedAmount, history.finalCompensationType)}
        </p>
      )}
    </section>
  );
}
