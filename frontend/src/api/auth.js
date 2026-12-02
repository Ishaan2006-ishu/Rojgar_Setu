import axios from 'axios';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

export function withBearerToken(token) {
  return {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  };
}

export const authApi = {
  async register(payload) {
    const response = await api.post('/auth/register', payload);
    return response.data;
  },

  async login(payload) {
    const response = await api.post('/auth/login', payload);
    return response.data;
  },

  async currentUser(token) {
    const response = await api.get('/auth/me', withBearerToken(token));
    return response.data;
  },

  async logout(token) {
    const response = await api.post('/auth/logout', {}, withBearerToken(token));
    return response.data;
  },
};

export function getApiErrorMessage(error) {
  const responseData = error?.response?.data;
  const message = [
    responseData?.error?.message,
    typeof responseData?.error === 'string' ? responseData.error : '',
    responseData?.message,
  ].find((candidate) => typeof candidate === 'string' && candidate.trim());
  if (message) return message.trim();

  if (error?.request) {
    return 'Could not reach the server. Check your connection and try again.';
  }

  return typeof error?.message === 'string' && error.message.trim()
    ? error.message.trim()
    : 'Something went wrong. Please try again.';
}
