import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, withBearerToken } from '../api/auth.js';
import { getMatchedJobs, getMatchedWorkers } from './matching.js';

vi.mock('../api/auth.js', () => ({
  api: { get: vi.fn() },
  withBearerToken: vi.fn((token) => ({ headers: { Authorization: `Bearer ${token}` } })),
}));

describe('matching service routes', () => {
  afterEach(() => vi.clearAllMocks());

  it('loads ranked worker jobs with the matching pagination contract', async () => {
    const response = { success: true, data: [], meta: { page: 2, limit: 10, total: 0, totalPages: 0 } };
    api.get.mockResolvedValue({ data: response });

    await expect(getMatchedJobs('access-token', { page: 2, limit: 10 })).resolves.toEqual(response);

    expect(api.get).toHaveBeenCalledWith('/matching/jobs', {
      headers: { Authorization: 'Bearer access-token' },
      params: { page: 2, limit: 10 },
    });
    expect(withBearerToken).toHaveBeenCalledWith('access-token');
  });

  it('loads matching workers for the selected requirement', async () => {
    const response = { success: true, data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } };
    api.get.mockResolvedValue({ data: response });

    await expect(getMatchedWorkers('access-token', 'job-1')).resolves.toEqual(response);

    expect(api.get).toHaveBeenCalledWith('/matching/workers/job-1', {
      headers: { Authorization: 'Bearer access-token' },
      params: {},
    });
  });
});
