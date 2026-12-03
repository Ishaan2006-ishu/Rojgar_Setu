import { api, withBearerToken } from '../api/auth.js';

export const HIRING_STATUSES = Object.freeze([
  'Pending',
  'Accepted',
  'Rejected',
  'Active',
  'Completed',
  'Cancelled',
]);

export const COMPENSATION_TYPES = Object.freeze([
  'Hourly',
  'Daily',
  'Monthly',
  'Fixed',
]);

const COMPENSATION_PERIODS = Object.freeze({
  Hourly: 'hour',
  Daily: 'day',
  Monthly: 'month',
});

function listParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== '' && value !== undefined),
  );
}

export function formatCompensation(amount, type) {
  const formattedAmount = new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount);

  if (type === 'Fixed') return `${formattedAmount} (fixed)`;
  const period = COMPENSATION_PERIODS[type];
  return period ? `${formattedAmount} / ${period}` : formattedAmount;
}

export async function createHiring(token, payload) {
  const response = await api.post('/hirings', payload, withBearerToken(token));
  return response.data.data;
}

export async function getEmployerHirings(token, params = {}) {
  const response = await api.get('/hirings/employer', {
    ...withBearerToken(token),
    params: listParams(params),
  });
  return response.data;
}

export async function getWorkerHirings(token, params = {}) {
  const response = await api.get('/hirings/worker', {
    ...withBearerToken(token),
    params: listParams(params),
  });
  return response.data;
}

export async function getHiringById(token, id) {
  const response = await api.get(
    `/hirings/${encodeURIComponent(id)}`,
    withBearerToken(token),
  );
  return response.data.data;
}

export async function respondToHiring(token, id, decision) {
  const response = await api.patch(
    `/hirings/${encodeURIComponent(id)}/respond`,
    { status: decision },
    withBearerToken(token),
  );
  return response.data.data;
}

export async function updateHiringStatus(token, id, status) {
  const response = await api.patch(
    `/hirings/${encodeURIComponent(id)}/status`,
    { status },
    withBearerToken(token),
  );
  return response.data.data;
}

export async function markServiceCompleted(token, id) {
  const response = await api.patch(
    `/hirings/${encodeURIComponent(id)}/complete`,
    {},
    withBearerToken(token),
  );
  return response.data.data;
}

export async function confirmServiceCompletion(token, id) {
  const response = await api.patch(
    `/hirings/${encodeURIComponent(id)}/confirm-completion`,
    {},
    withBearerToken(token),
  );
  return response.data.data;
}

export async function reportServiceProblem(token, id, description) {
  const response = await api.post(
    `/hirings/${encodeURIComponent(id)}/dispute`,
    { description },
    withBearerToken(token),
  );
  return response.data.data;
}

export async function getNegotiationHistory(token, hiringId) {
  const response = await api.get(
    `/negotiations/${encodeURIComponent(hiringId)}/history`,
    withBearerToken(token),
  );
  return response.data.data;
}

export async function submitCounteroffer(token, hiringId, payload) {
  const response = await api.post(
    `/negotiations/${encodeURIComponent(hiringId)}/offers`,
    payload,
    withBearerToken(token),
  );
  return response.data.data;
}

export async function respondToNegotiationOffer(token, offerId, decision) {
  const response = await api.patch(
    `/negotiations/offers/${encodeURIComponent(offerId)}/respond`,
    { decision },
    withBearerToken(token),
  );
  return response.data.data;
}
