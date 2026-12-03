import { api, withBearerToken } from '../api/auth.js';

export const APPLICATION_STATUS = Object.freeze({
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  REJECTED: 'rejected',
  WITHDRAWN: 'withdrawn',
});

function listParams(filters = {}) {
  return Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== '' && value !== undefined),
  );
}

async function updateApplicationStatus(token, applicationId, status) {
  const response = await api.patch(
    `/applications/${applicationId}/status`,
    { status },
    withBearerToken(token),
  );
  return response.data.data;
}

async function applyToRequirement(token, requirementId, payload = {}) {
  const response = await api.post(
    `/requirements/${requirementId}/applications`,
    payload,
    withBearerToken(token),
  );
  return response.data.data;
}

export const applicationsApi = {
  async apply(token, requirementId, payload = {}) {
    return applyToRequirement(token, requirementId, payload);
  },

  async applyToRequirement(token, requirementId, payload = {}) {
    return applyToRequirement(token, requirementId, payload);
  },

  async listMine(token, filters = {}) {
    const response = await api.get('/applications/me', {
      ...withBearerToken(token),
      params: listParams(filters),
    });
    return response.data;
  },

  async listForRequirement(token, requirementId, filters = {}) {
    const response = await api.get(`/requirements/${requirementId}/applications`, {
      ...withBearerToken(token),
      params: listParams(filters),
    });
    return response.data;
  },

  async withdraw(token, applicationId) {
    const response = await api.post(
      `/applications/${applicationId}/withdraw`,
      {},
      withBearerToken(token),
    );
    return response.data.data;
  },

  async updateStatus(token, applicationId, status) {
    return updateApplicationStatus(token, applicationId, status);
  },

  async accept(token, applicationId) {
    return updateApplicationStatus(token, applicationId, APPLICATION_STATUS.ACCEPTED);
  },

  async reject(token, applicationId) {
    return updateApplicationStatus(token, applicationId, APPLICATION_STATUS.REJECTED);
  },
};
