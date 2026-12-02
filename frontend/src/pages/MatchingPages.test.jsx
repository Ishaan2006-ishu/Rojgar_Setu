import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthContext } from '../auth/auth-context.js';
import { jobsApi } from '../services/jobs.js';
import { getMatchedJobs, getMatchedWorkers } from '../services/matching.js';
import {
  EmployerMatchedWorkersPage,
  WorkerRecommendedJobsPage,
} from './MatchingPages.jsx';

vi.mock('../services/jobs.js', () => ({
  jobsApi: { getById: vi.fn() },
}));
vi.mock('../services/matching.js', () => ({
  getMatchedJobs: vi.fn(),
  getMatchedWorkers: vi.fn(),
}));

function renderWithUser(element, path, capabilities) {
  return render(
    <AuthContext.Provider value={{ token: 'access-token', user: { capabilities } }}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/jobs/recommended" element={element} />
          <Route path="/employer/jobs/:jobId/matches" element={element} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('matching journeys', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders matched job data and links to the application details route', async () => {
    getMatchedJobs.mockResolvedValue({
      data: [{
        _id: 'requirement-1',
        title: 'Paint the community hall',
        occupation: 'Painter',
        description: 'Interior painting work.',
        vacanciesTotal: 2,
        vacanciesFilled: 0,
        match: { score: 90, reasons: ['skills_match'] },
      }],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });

    renderWithUser(<WorkerRecommendedJobsPage />, '/jobs/recommended', ['worker']);

    const jobLink = await screen.findByRole('link', { name: /Paint the community hall/ });
    expect(jobLink).toHaveAttribute('href', '/jobs/requirement-1');
    expect(jobLink).toHaveTextContent('90% match');
    expect(jobLink).toHaveTextContent('Skills match');
  });

  it('renders job-specific matching workers and links to their profiles', async () => {
    jobsApi.getById.mockResolvedValue({ _id: 'requirement-1', title: 'Paint the hall' });
    getMatchedWorkers.mockResolvedValue({
      data: [{
        _id: 'worker-profile-1',
        occupation: 'Painter',
        skills: ['Painting'],
        experienceYears: 5,
        location: { city: 'Pune' },
        match: { score: 85, reasons: ['occupation_match'] },
      }],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });

    renderWithUser(
      <EmployerMatchedWorkersPage />,
      '/employer/jobs/requirement-1/matches',
      ['employer'],
    );

    expect(await screen.findByText('Paint the hall')).toBeInTheDocument();
    const workerLink = screen.getByRole('link', { name: /View worker profile/ });
    expect(workerLink).toHaveAttribute('href', '/discovery/worker-profile-1');
    expect(workerLink).toHaveTextContent('85% match');
  });
});
