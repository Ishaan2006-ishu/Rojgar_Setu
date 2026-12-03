import { api, withBearerToken } from '../api/auth.js';

export async function getHiringPayments(token, hiringId) {
  const response = await api.get(
    `/payments/hiring/${encodeURIComponent(hiringId)}`,
    withBearerToken(token),
  );
  return response.data.data;
}

export async function getMyPayments(token) {
  const response = await api.get('/payments/my-payments', withBearerToken(token));
  return response.data.data;
}

export async function createAdvanceOrder(token, hiringId) {
  const response = await api.post(
    '/payments/create-order',
    { hiringId },
    withBearerToken(token),
  );
  return response.data.data;
}

export async function createFinalPaymentOrder(token, hiringId) {
  const response = await api.post(
    '/payments/create-final-order',
    { hiringId },
    withBearerToken(token),
  );
  return response.data.data;
}

export async function verifyAdvancePayment(token, payload) {
  const response = await api.post('/payments/verify', payload, withBearerToken(token));
  return response.data.data;
}
