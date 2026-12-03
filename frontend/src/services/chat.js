import { io } from 'socket.io-client';
import { api, withBearerToken } from '../api/auth.js';

export async function listConversations(token) {
  const response = await api.get('/chat/conversations', withBearerToken(token));
  return response.data.data;
}

export async function createConversation(token, contextType, contextId) {
  const response = await api.post(
    '/chat/conversations',
    { contextType, contextId },
    withBearerToken(token),
  );
  return response.data.data;
}

export async function listMessages(token, conversationId) {
  const response = await api.get(
    `/chat/conversations/${encodeURIComponent(conversationId)}/messages`,
    withBearerToken(token),
  );
  return response.data.data;
}

export function createChatSocket(token) {
  const baseUrl = import.meta.env.VITE_API_BASE_URL
    ? new URL(import.meta.env.VITE_API_BASE_URL, window.location.origin).origin
    : window.location.origin;
  return io(baseUrl, {
    auth: { token },
    reconnection: true,
    reconnectionAttempts: Infinity,
  });
}
