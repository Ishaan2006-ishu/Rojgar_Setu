import { api, withBearerToken } from './auth.js';

function profileApi(path) {
  return {
    async get(token) {
      const response = await api.get(`${path}/profile/me`, withBearerToken(token));
      return response.data.profile;
    },

    async create(token, payload) {
      const response = await api.post(
        `${path}/profile`,
        payload,
        withBearerToken(token),
      );
      return response.data.profile;
    },

    async update(token, payload) {
      const response = await api.patch(
        `${path}/profile/me`,
        payload,
        withBearerToken(token),
      );
      return response.data.profile;
    },
  };
}

export const workerProfileApi = profileApi('/workers');
export const employerProfileApi = profileApi('/employers');
