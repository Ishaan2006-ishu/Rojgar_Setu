import { api, withBearerToken } from '../api/auth.js';

function listParams(filters = {}) {
  return Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== '' && value !== undefined),
  );
}

export const invitationsApi = {
  async listReceived(token, filters = {}) {
    const response = await api.get('/invitations/me', {
      ...withBearerToken(token),
      params: listParams(filters),
    });
    return response.data;
  },

  async listSent(token, filters = {}) {
    const response = await api.get('/invitations/sent', {
      ...withBearerToken(token),
      params: listParams(filters),
    });
    return response.data;
  },

  async send(token, requirementId, payload) {
    const response = await api.post(
      `/requirements/${requirementId}/invitations`,
      payload,
      withBearerToken(token),
    );
    return response.data.data;
  },

  async respond(token, invitationId, decision) {
    const response = await api.patch(
      `/invitations/${invitationId}/response`,
      { decision },
      withBearerToken(token),
    );
    return response.data.data;
  },

  async cancel(token, invitationId) {
    const response = await api.patch(
      `/invitations/${invitationId}/cancel`,
      {},
      withBearerToken(token),
    );
    return response.data.data;
  },
};
