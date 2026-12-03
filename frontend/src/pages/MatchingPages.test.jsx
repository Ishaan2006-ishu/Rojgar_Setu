import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthContext } from '../auth/auth-context.js';
import { jobsApi } from '../services/jobs.js';
import { getMatchedJobs, getMatchedWorkers } from '../services/matching.js';
import { invitationsApi } from '../services/invitations.js';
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
vi.mock('../services/invitations.js', () => ({
  invitationsApi: { send: vi.fn() },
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
        employer: { name: 'Local Employer' },
        pricing: { method: 'fixed', amount: 1500, currency: 'INR', unit: 'per_day' },
        match: { score: 90, reasons: ['skills_match'] },
      }],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });

    renderWithUser(<WorkerRecommendedJobsPage />, '/jobs/recommended', ['worker']);

    const jobLink = await screen.findByRole('link', { name: /Paint the community hall/ });
    expect(jobLink).toHaveAttribute('href', '/jobs/requirement-1');
    const jobCard = jobLink.closest('article');
    expect(jobCard).toHaveTextContent('90% match');
    expect(jobCard).toHaveTextContent('Skills match');
    expect(jobCard).toHaveTextContent('Local Employer');
    expect(jobCard).toHaveTextContent('1,500.00 / day');
    expect(screen.getByRole('link', { name: 'Apply' })).toHaveAttribute('href', '/jobs/requirement-1');
  });

  it('renders job-specific matching workers and links to their profiles', async () => {
    jobsApi.getById.mockResolvedValue({ _id: 'requirement-1', title: 'Paint the hall' });
    getMatchedWorkers.mockResolvedValue({
      data: [{
        _id: 'worker-profile-1',
        name: 'Aman Sharma',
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
    expect(workerLink.closest('article')).toHaveTextContent('85% match');
    expect(workerLink.closest('article')).toHaveTextContent('Aman Sharma');
    expect(workerLink.closest('article')).toHaveTextContent('Painting');
    expect(screen.getByRole('button', { name: 'Invite' })).toBeInTheDocument();
  });

  it('sorts matched jobs in descending score order and surfaces loading and empty states', async () => {
    getMatchedJobs.mockResolvedValue({
      data: [
        { _id: 'job-low', title: 'Lower match', match: { score: 40 } },
        { _id: 'job-high', title: 'Higher match', match: { score: 92 } },
      ],
      meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
    });

    renderWithUser(<WorkerRecommendedJobsPage />, '/jobs/recommended', ['worker']);

    const higherMatch = await screen.findByRole('link', { name: 'Higher match' });
    const lowerMatch = screen.getByRole('link', { name: 'Lower match' });
    expect(higherMatch.compareDocumentPosition(lowerMatch) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    getMatchedJobs.mockResolvedValueOnce({
      data: [],
      meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
    cleanup();
    renderWithUser(<WorkerRecommendedJobsPage />, '/jobs/recommended', ['worker']);
    expect(await screen.findByText(/No job recommendations yet/)).toBeInTheDocument();
  });

  it('shows matching API errors and retries the request', async () => {
    getMatchedJobs
      .mockRejectedValueOnce({
        response: { data: { error: { message: 'Matching service is unavailable' } } },
      })
      .mockResolvedValueOnce({
        data: [{ _id: 'job-retried', title: 'Recovered recommendation', match: { score: 76 } }],
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
      });

    renderWithUser(<WorkerRecommendedJobsPage />, '/jobs/recommended', ['worker']);

    expect(await screen.findByRole('alert')).toHaveTextContent('Matching service is unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('link', { name: 'Recovered recommendation' })).toBeInTheDocument();
    expect(getMatchedJobs).toHaveBeenCalledTimes(2);
  });

  it('sends an employer invitation through the existing invitation API', async () => {
    jobsApi.getById.mockResolvedValue({ _id: 'requirement-1', title: 'Paint the hall' });
    getMatchedWorkers.mockResolvedValue({
      data: [{
        _id: 'worker-profile-1',
        name: 'Aman Sharma',
        occupation: 'Painter',
        skills: ['Painting'],
        experienceYears: 5,
        location: { city: 'Pune' },
        match: { score: 85 },
      }],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
    invitationsApi.send.mockResolvedValue({ _id: 'invitation-1' });

    renderWithUser(
      <EmployerMatchedWorkersPage />,
      '/employer/jobs/requirement-1/matches',
      ['employer'],
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Invite' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Invitation sent successfully.');
    expect(invitationsApi.send).toHaveBeenCalledWith(
      'access-token',
      'requirement-1',
      { workerProfileId: 'worker-profile-1' },
    );
  });
});
