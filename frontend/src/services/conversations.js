import { api, withBearerToken } from '../api/auth.js';

export async function getConversations(token) {
  const response = await api.get('/conversations', withBearerToken(token));
  return response.data.data;
}

export async function openApplicationConversation(token, applicationId) {
  const response = await api.post(
    `/conversations/applications/${encodeURIComponent(applicationId)}/open`,
    {},
    withBearerToken(token),
  );
  return response.data.data;
}

export async function openHiringConversation(token, hiringId) {
  const response = await api.post(
    `/conversations/hirings/${encodeURIComponent(hiringId)}/open`,
    {},
    withBearerToken(token),
  );
  return response.data.data;
}

export async function getConversation(token, conversationId) {
  const response = await api.get(
    `/conversations/${encodeURIComponent(conversationId)}`,
    withBearerToken(token),
  );
  return response.data.data;
}

export async function getConversationMessages(token, conversationId, { before, limit = 50 } = {}) {
  const response = await api.get(
    `/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      ...withBearerToken(token),
      params: { limit, ...(before && { before }) },
    },
  );
  return response.data.data;
}

export async function sendConversationMessage(token, conversationId, content) {
  const response = await api.post(
    `/conversations/${encodeURIComponent(conversationId)}/messages`,
    { content },
    withBearerToken(token),
  );
  return response.data.data;
}
