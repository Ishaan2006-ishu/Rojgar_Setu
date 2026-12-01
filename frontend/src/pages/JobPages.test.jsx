import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../auth/auth-context.js';
import { MemoryRouter } from 'react-router-dom';
import { jobsApi } from '../services/jobs.js';
import {
  EmployerJobsPage,
  JobListingPage,
  JobPostingPage,
} from './JobPages.jsx';

vi.mock('../services/jobs.js', () => ({
  jobsApi: {
    create: vi.fn(),
    listAvailable: vi.fn(),
    getById: vi.fn(),
    listMine: vi.fn(),
    update: vi.fn(),
    close: vi.fn(),
  },
}));

const requirement = {
  _id: 'requirement-1',
  title: 'Paint community hall',
  description: 'Prepare and paint the interior.',
  occupation: 'Painter',
  requiredSkills: ['Painting'],
  workLocation: { area: 'Central', city: 'Pune', coordinates: [73.8, 18.5] },
  schedule: { startAt: '2027-01-02T09:00:00.000Z', durationHours: 8 },
  vacanciesTotal: 2,
  vacanciesFilled: 0,
  pricing: { method: 'fixed', amount: 5000, currency: 'INR', unit: 'per_job' },
  status: 'open',
};

function renderPage(page) {
  return render(
    <AuthContext.Provider value={{ token: 'access-token', user: { capabilities: ['employer'] } }}>
      <MemoryRouter>{page}</MemoryRouter>
    </AuthContext.Provider>,
  );
}

function fillJobForm({ title = 'Paint community hall', method = 'fixed' } = {}) {
  fireEvent.change(screen.getByLabelText('Job title'), { target: { value: title } });
  fireEvent.change(screen.getByLabelText('Occupation'), { target: { value: 'Painter' } });
  fireEvent.change(screen.getByLabelText(/Required skills/), { target: { value: 'Painting, Preparation' } });
  fireEvent.change(screen.getByLabelText('Work type'), { target: { value: 'short_term' } });
  fireEvent.change(screen.getByLabelText('Area'), { target: { value: 'Central' } });
  fireEvent.change(screen.getByLabelText('Work date and time'), {
    target: { value: '2027-01-02T09:00' },
  });
  fireEvent.change(screen.getByLabelText('Duration (hours)'), { target: { value: '8' } });
  fireEvent.change(screen.getByLabelText('Total vacancies'), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText('Pricing type'), { target: { value: method } });
  if (method === 'fixed') {
    fireEvent.change(screen.getByLabelText('Compensation amount'), { target: { value: '5000' } });
  }
}

describe('job pages', () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists opportunities with their pricing type labels', async () => {
    jobsApi.listAvailable.mockResolvedValue({
      data: [
        requirement,
        { ...requirement, _id: 'requirement-2', title: 'Kitchen help', pricing: { method: 'open_to_offers' } },
        { ...requirement, _id: 'requirement-3', title: 'Delivery assistant', pricing: { method: 'negotiable' } },
      ],
    });

    renderPage(<JobListingPage />);

    expect(await screen.findByRole('heading', { name: 'Browse jobs' })).toBeInTheDocument();
    expect(await screen.findByText('Paint community hall')).toBeInTheDocument();
    expect(document.querySelector('.job-card .pricing-fixed')).toHaveTextContent('Fixed');
    expect(document.querySelector('.job-card .pricing-open_to_offers')).toHaveTextContent('Open to offers');
    expect(document.querySelector('.job-card .pricing-negotiable')).toHaveTextContent('Negotiable');
    expect(screen.getAllByText('Central, Pune')).toHaveLength(3);
  });

  it('validates required fields before creating a requirement', async () => {
    jobsApi.create.mockResolvedValue(requirement);
    renderPage(<JobPostingPage />);
    fillJobForm({ title: 'ok' });

    fireEvent.submit(screen.getByRole('button', { name: 'Post job' }).closest('form'));

    expect(await screen.findByText('Job title must be between 3 and 120 characters.')).toBeInTheDocument();
    expect(jobsApi.create).not.toHaveBeenCalled();
  });

  it('submits the backend pricing enum and GeoJSON coordinate order', async () => {
    jobsApi.create.mockResolvedValue(requirement);
    renderPage(<JobPostingPage />);
    fillJobForm();
    fireEvent.change(screen.getByLabelText('Longitude (optional)'), { target: { value: '73.8' } });
    fireEvent.change(screen.getByLabelText('Latitude (optional)'), { target: { value: '18.5' } });

    fireEvent.submit(screen.getByRole('button', { name: 'Post job' }).closest('form'));

    await waitFor(() => expect(jobsApi.create).toHaveBeenCalledOnce());
    expect(jobsApi.create).toHaveBeenCalledWith('access-token', expect.objectContaining({
      workType: 'short_term',
      workLocation: expect.objectContaining({ coordinates: [73.8, 18.5] }),
      pricing: expect.objectContaining({ method: 'fixed', amount: 5000 }),
      schedule: expect.objectContaining({ durationHours: 8 }),
    }));
  });

  it('allows employers to edit and close their own open requirement', async () => {
    jobsApi.listMine.mockResolvedValue({ data: [requirement] });
    jobsApi.update.mockResolvedValue({ ...requirement, title: 'Updated hall painting' });
    jobsApi.close.mockResolvedValue({ ...requirement, status: 'closed' });
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    renderPage(<EmployerJobsPage />);
    expect(await screen.findByText('Paint community hall')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit requirement' }));
    fireEvent.change(screen.getByLabelText('Job title'), { target: { value: 'Updated hall painting' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(jobsApi.update).toHaveBeenCalledOnce());
    expect(await screen.findByText('Updated hall painting')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close job' }));
    await waitFor(() => expect(jobsApi.close).toHaveBeenCalledWith('access-token', requirement._id));
    expect(await screen.findByText('closed')).toBeInTheDocument();
    expect(window.confirm).toHaveBeenCalledOnce();
    vi.restoreAllMocks();
  });
});
