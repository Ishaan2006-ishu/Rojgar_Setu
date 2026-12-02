import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../auth/auth-context.js';
import { applicationsApi } from '../services/applications.js';
import { jobsApi } from '../services/jobs.js';
import WorkerApplicationsPage from './WorkerApplicationsPage.jsx';

vi.mock('../services/applications.js', () => ({
  APPLICATION_STATUS: {
    PENDING: 'pending',
    ACCEPTED: 'accepted',
    REJECTED: 'rejected',
    WITHDRAWN: 'withdrawn',
  },
  applicationsApi: {
    listMine: vi.fn(),
    withdraw: vi.fn(),
  },
}));

vi.mock('../services/jobs.js', () => ({
  jobsApi: {
    getById: vi.fn(),
  },
}));

const application = {
  _id: 'application-1',
  status: 'pending',
  message: 'I can start next week.',
  createdAt: '2026-04-10T09:00:00.000Z',
  updatedAt: '2026-04-10T09:00:00.000Z',
  requirement: {
    _id: 'requirement-1',
    title: 'Paint community hall',
    occupation: 'Painter',
    pricing: { method: 'fixed', amount: 5000, currency: 'INR', unit: 'per_job' },
    schedule: { startAt: '2026-05-01T08:00:00.000Z', durationHours: 8 },
  },
};

const requirementDetails = {
  ...application.requirement,
  description: 'Prepare and paint the interior.',
  requiredSkills: ['Painting'],
  workLocation: { area: 'Central', city: 'Pune' },
};

function response(data, total = data.length) {
  return {
    data,
    meta: { page: 1, limit: 50, total, totalPages: 1 },
  };
}

function renderPage({ capabilities = ['worker'] } = {}) {
  return render(
    <AuthContext.Provider value={{
      token: 'access-token',
      user: { capabilities },
    }}
    >
      <MemoryRouter>
        <WorkerApplicationsPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('WorkerApplicationsPage', () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.clearAllMocks();
    applicationsApi.listMine.mockResolvedValue(response([application]));
    applicationsApi.withdraw.mockResolvedValue({ ...application, status: 'withdrawn' });
    jobsApi.getById.mockResolvedValue(requirementDetails);
  });

  it('loads submitted applications and fetches requirement details for the modal', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Paint community hall' })).toBeInTheDocument();
    expect(applicationsApi.listMine).toHaveBeenCalledWith(
      'access-token',
      { page: 1, limit: 50 },
    );

    fireEvent.click(screen.getByRole('button', { name: 'View Details' }));
    expect(await screen.findByText('Prepare and paint the interior.')).toBeInTheDocument();
    expect(jobsApi.getById).toHaveBeenCalledWith('access-token', 'requirement-1');
  });

  it('filters applications by backend status and shows withdrawn in the filter tabs', async () => {
    applicationsApi.listMine
      .mockResolvedValueOnce(response([application]))
      .mockResolvedValueOnce(response([{ ...application, status: 'accepted' }]));
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Paint community hall' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Accepted' }));

    await waitFor(() => {
      expect(applicationsApi.listMine).toHaveBeenLastCalledWith(
        'access-token',
        { page: 1, limit: 50, status: 'accepted' },
      );
    });
    expect(await screen.findByLabelText('Application status: Accepted')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Withdrawn' })).toBeInTheDocument();
  });

  it('links to open jobs when the worker has no applications', async () => {
    applicationsApi.listMine.mockResolvedValue(response([], 0));
    renderPage();

    expect(await screen.findByRole('heading', { name: 'No applications yet' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse open jobs' })).toHaveAttribute('href', '/jobs');
  });

  it('shows a retryable loading error', async () => {
    applicationsApi.listMine
      .mockRejectedValueOnce({ response: { data: { error: { message: 'Applications unavailable' } } } })
      .mockResolvedValueOnce(response([application]));
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Applications unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Paint community hall' })).toBeInTheDocument();
  });

  it('optimistically marks an application withdrawn after confirmation', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Paint community hall' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }));
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw application' }));

    expect(await screen.findByLabelText('Application status: Withdrawn')).toBeInTheDocument();
    expect(applicationsApi.withdraw).toHaveBeenCalledWith('access-token', 'application-1');
    expect(screen.queryByRole('button', { name: 'Withdraw' })).not.toBeInTheDocument();
  });

  it('shows role-based access feedback without requesting applications', () => {
    renderPage({ capabilities: ['employer'] });

    expect(screen.getByRole('heading', { name: 'Worker access required' })).toBeInTheDocument();
    expect(applicationsApi.listMine).not.toHaveBeenCalled();
  });
});
