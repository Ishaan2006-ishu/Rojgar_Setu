import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../auth/auth-context.js';
import { searchJobs } from '../api/discovery.js';
import JobDiscoveryPage from './JobDiscoveryPage.jsx';

vi.mock('../api/discovery.js', () => ({ searchJobs: vi.fn() }));

describe('JobDiscoveryPage', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('uses the discovery endpoint response and links results to their job details', async () => {
    searchJobs.mockResolvedValue({
      success: true,
      data: [{
        _id: 'requirement-1',
        title: 'Paint the community hall',
        occupation: 'Painter',
        description: 'Interior painting work.',
        workLocation: { city: 'Pune' },
        vacanciesTotal: 2,
        vacanciesFilled: 0,
      }],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });

    render(
      <AuthContext.Provider value={{ token: 'access-token', user: { capabilities: ['worker'] } }}>
        <MemoryRouter initialEntries={['/jobs/discover']}>
          <JobDiscoveryPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    const job = await screen.findByRole('link', { name: /Paint the community hall/ });
    expect(job).toHaveAttribute('href', '/jobs/requirement-1');
    await waitFor(() => {
      expect(searchJobs).toHaveBeenCalledWith('access-token', { page: 1, limit: 20 });
    });
  });
});
