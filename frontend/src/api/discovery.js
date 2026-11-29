// Frontend API client for worker discovery
// Uses the shared apiClient (see src/api/apiClient.js) if it exists.
// If the project does not have a generic apiClient, replace the fetch logic
// with whatever HTTP helper the project uses.

import { apiClient } from "./apiClient.js"; // adjust import if path differs

// Search workers with optional query parameters
export const searchWorkers = async (token, params = {}) => {
  // token is the bearer token from useAuth()
  return apiClient.get("/discovery/workers", token, { params });
};

// Get a single discoverable worker by id
export const getWorker = async (token, id) => {
  return apiClient.get(`/discovery/workers/${id}`, token);
};
