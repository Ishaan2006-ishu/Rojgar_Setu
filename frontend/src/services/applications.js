import { api, withBearerToken } from '../api/auth.js';

function listParams(filters = {}) {
  return Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== '' && value !== undefined),
  );
}

export const applicationsApi = {
  async applyToRequirement(token, requirementId, payload) {
    const response = await api.post(
      `/requirements/${requirementId}/applications`,
      payload,
      withBearerToken(token),
    );
    return response.data.data;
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
    const response = await api.patch(
      `/applications/${applicationId}/status`,
      { status },
      withBearerToken(token),
    );
    return response.data.data;
  },
};
