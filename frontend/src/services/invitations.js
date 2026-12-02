import { api, withBearerToken } from '../api/auth.js';

export const INVITATION_STATUS = Object.freeze({
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
});

function listParams(filters = {}) {
  return Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== '' && value !== undefined),
  );
}

async function respondToInvitation(token, invitationId, decision) {
  const response = await api.patch(
    `/invitations/${invitationId}/response`,
    { decision },
    withBearerToken(token),
  );
  return response.data.data;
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

  async respond(token, invitationId, decision) {
    return respondToInvitation(token, invitationId, decision);
  },

  async accept(token, invitationId) {
    return respondToInvitation(token, invitationId, INVITATION_STATUS.ACCEPTED);
  },

  async reject(token, invitationId) {
    return respondToInvitation(token, invitationId, INVITATION_STATUS.REJECTED);
  },

  async send(token, requirementId, payload) {
    const response = await api.post(
      `/requirements/${requirementId}/invitations`,
      payload,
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
