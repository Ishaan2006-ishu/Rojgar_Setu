import { api, withBearerToken } from './auth.js';

export async function searchWorkers(token, params = {}) {
  const response = await api.get(
    '/discovery/workers',
    { ...withBearerToken(token), params },
  );
  return response.data;
}

export async function getWorker(token, id) {
  const response = await api.get(
    `/discovery/workers/${encodeURIComponent(id)}`,
    withBearerToken(token),
  );
  return response.data;
}

export async function searchJobs(token, params = {}) {
  const response = await api.get(
    '/discovery/jobs',
    { ...withBearerToken(token), params },
  );
  return response.data;
}

export async function getDiscoverableJob(token, id) {
  const response = await api.get(
    `/discovery/jobs/${encodeURIComponent(id)}`,
    withBearerToken(token),
  );
  return response.data.data;
}
