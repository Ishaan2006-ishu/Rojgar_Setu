import { api, withBearerToken } from '../api/auth.js';

function listParams(filters = {}) {
  return Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== '' && value !== undefined),
  );
}

export const jobsApi = {
  async create(token, payload) {
    const response = await api.post('/requirements', payload, withBearerToken(token));
    return response.data.data;
  },

  async listAvailable(token, filters = {}) {
    const response = await api.get('/requirements', {
      ...withBearerToken(token),
      params: listParams(filters),
    });
    return response.data;
  },

  async getById(token, id) {
    const response = await api.get(`/requirements/${id}`, withBearerToken(token));
    return response.data.data;
  },

  async listMine(token, filters = {}) {
    const response = await api.get('/requirements/my', {
      ...withBearerToken(token),
      params: listParams(filters),
    });
    return response.data;
  },

  async update(token, id, payload) {
    const response = await api.patch(
      `/requirements/${id}`,
      payload,
      withBearerToken(token),
    );
    return response.data.data;
  },

  async close(token, id, payload = {}) {
    const response = await api.patch(
      `/requirements/${id}/close`,
      payload,
      withBearerToken(token),
    );
    return response.data.data;
  },
};
