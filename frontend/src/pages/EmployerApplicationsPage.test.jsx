import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../auth/auth-context.js';
import { applicationsApi } from '../services/applications.js';
import { jobsApi } from '../services/jobs.js';
import { getEmployerHirings } from '../services/hirings.js';
import EmployerApplicationsPage from './EmployerApplicationsPage.jsx';

vi.mock('../services/applications.js', () => ({
  APPLICATION_STATUS: {
    PENDING: 'pending',
    ACCEPTED: 'accepted',
    REJECTED: 'rejected',
    WITHDRAWN: 'withdrawn',
  },
  applicationsApi: {
    listForRequirement: vi.fn(),
    accept: vi.fn(),
    reject: vi.fn(),
  },
}));

vi.mock('../services/jobs.js', () => ({
  jobsApi: {
    listMine: vi.fn(),
  },
}));

vi.mock('../services/hirings.js', () => ({
  COMPENSATION_TYPES: ['Hourly', 'Daily', 'Monthly', 'Fixed'],
  createHiring: vi.fn(),
  getEmployerHirings: vi.fn(),
}));

const job = {
  _id: 'requirement-1',
  title: 'Paint community hall',
  occupation: 'Painter',
  description: 'Prepare and paint the interior.',
  workLocation: { area: 'Central', city: 'Pune' },
  schedule: { startAt: '2027-01-02T09:00:00.000Z' },
  pricing: { method: 'fixed', amount: 5000, currency: 'INR', unit: 'per_job' },
};

const pendingApplication = {
  _id: 'application-1',
  requirement: 'requirement-1',
  status: 'pending',
  createdAt: '2026-04-10T09:00:00.000Z',
  updatedAt: '2026-04-10T09:00:00.000Z',
  worker: {
    name: 'Asha Rao',
    occupation: 'Painter',
    experienceYears: 5,
    skills: ['Painting'],
    location: { area: 'West', city: 'Pune' },
    bio: 'Experienced painter.',
  },
};

function response(data) {
  return {
    data,
    meta: { page: 1, limit: 50, total: data.length, totalPages: data.length ? 1 : 0 },
  };
}

function renderPage({ capabilities = ['employer'] } = {}) {
  return render(
    <AuthContext.Provider value={{
      token: 'access-token',
      user: { capabilities },
    }}
    >
      <MemoryRouter>
        <EmployerApplicationsPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('EmployerApplicationsPage', () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.clearAllMocks();
    jobsApi.listMine.mockResolvedValue(response([job]));
    applicationsApi.listForRequirement.mockResolvedValue(response([pendingApplication]));
    applicationsApi.accept.mockResolvedValue({ ...pendingApplication, status: 'accepted' });
    applicationsApi.reject.mockResolvedValue({ ...pendingApplication, status: 'rejected' });
    getEmployerHirings.mockResolvedValue(response([]));
  });

  it('loads job applications and shows the applicant profile details', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Paint community hall' })).toBeInTheDocument();
    expect(screen.getByText('Asha Rao')).toBeInTheDocument();
    expect(screen.getByText('5 years experience')).toBeInTheDocument();
    expect(applicationsApi.listForRequirement).toHaveBeenCalledWith(
      'access-token',
      'requirement-1',
      { page: 1, limit: 50 },
    );

    fireEvent.click(screen.getByRole('button', { name: 'View Details' }));
    expect(await screen.findByText('Experienced painter.')).toBeInTheDocument();
  });

  it('confirms an application review and updates its status locally', async () => {
    renderPage();
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    fireEvent.click(screen.getByRole('button', { name: 'Accept application' }));

    expect(await screen.findByLabelText('Application status: Accepted')).toBeInTheDocument();
    expect(applicationsApi.accept).toHaveBeenCalledWith('access-token', 'application-1');
    expect(screen.getByRole('status')).toHaveTextContent('Application accepted.');
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument();
    });
  });

  it('filters applications by status without another API request', async () => {
    const acceptedApplication = {
      ...pendingApplication,
      _id: 'application-2',
      status: 'accepted',
      worker: { ...pendingApplication.worker, name: 'Ravi Singh' },
    };
    applicationsApi.listForRequirement.mockResolvedValue(response([
      pendingApplication,
      acceptedApplication,
    ]));
    renderPage();

    expect(await screen.findByText('Asha Rao')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Accepted' }));

    expect(screen.getByText('Ravi Singh')).toBeInTheDocument();
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument();
    expect(applicationsApi.listForRequirement).toHaveBeenCalledOnce();
  });

  it('offers hiring for accepted applications and guards existing offers', async () => {
    const acceptedApplication = {
      ...pendingApplication,
      status: 'accepted',
      worker: { ...pendingApplication.worker, _id: 'worker-1' },
    };
    applicationsApi.listForRequirement.mockResolvedValue(response([acceptedApplication]));
    renderPage();

    expect(await screen.findByRole('button', { name: 'Initiate hiring' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Initiate hiring' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Create offer for Asha Rao');

    cleanup();
    getEmployerHirings.mockResolvedValue(response([{
      _id: 'hiring-1',
      applicationId: 'application-1',
      status: 'Pending',
    }]));
    renderPage();
    expect(await screen.findByText('Hiring offer already created')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Initiate hiring' })).not.toBeInTheDocument();
  });

  it('shows a retryable loading error and employer access feedback', async () => {
    jobsApi.listMine
      .mockRejectedValueOnce({ response: { data: { error: { message: 'Jobs unavailable' } } } })
      .mockResolvedValueOnce(response([job]));
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Jobs unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument();

    cleanup();
    vi.clearAllMocks();
    renderPage({ capabilities: ['worker'] });
    expect(screen.getByRole('heading', { name: 'Employer access required' })).toBeInTheDocument();
    expect(jobsApi.listMine).not.toHaveBeenCalled();
  });
});
