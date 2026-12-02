import { api, withBearerToken } from '../api/auth.js';

export async function getMatchedJobs(token, params = {}) {
  const response = await api.get('/matching/jobs', {
    ...withBearerToken(token),
    params,
  });
  return response.data;
}

export async function getMatchedWorkers(token, jobId, params = {}) {
  const response = await api.get(
    `/matching/workers/${encodeURIComponent(jobId)}`,
    {
      ...withBearerToken(token),
      params,
    },
  );
  return response.data;
}
