import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../auth/auth-context.js';
import { DashboardPage } from './DashboardPage.jsx';

vi.mock('../services/matching.js', () => ({
  getMatchedJobs: vi.fn().mockResolvedValue({
    data: [{
      _id: 'recommended-job',
      title: 'Warehouse assistant',
      occupation: 'Helper',
      workLocation: { city: 'Delhi' },
      pricing: { method: 'fixed', amount: 1000, currency: 'INR', unit: 'per_day' },
      match: { score: 88 },
    }],
    meta: { page: 1, limit: 3, total: 1, totalPages: 1 },
  }),
}));

function renderDashboard(capabilities) {
  return render(
    <AuthContext.Provider value={{
      logout: vi.fn(),
      token: 'access-token',
      user: { name: 'Asha Rao', email: 'asha@example.test', capabilities },
    }}
    >
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('DashboardPage role navigation', () => {
  afterEach(cleanup);

  it('shows worker links only for worker accounts and employer links only for employers', () => {
    renderDashboard(['worker']);

    expect(screen.getByRole('link', { name: /My applications/ })).toHaveAttribute('href', '/applications');
    expect(screen.getByRole('link', { name: /My invitations/ })).toHaveAttribute('href', '/invitations');
    expect(screen.getByRole('link', { name: /Worker profile/ })).toHaveAttribute('href', '/profiles/worker');
    expect(screen.queryByRole('link', { name: /Post a job/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /My posted jobs/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Received applications/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Sent invitations/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Employer profile/ })).not.toBeInTheDocument();
  });

  it('shows employer links only for employer accounts', () => {
    renderDashboard(['employer']);

    expect(screen.getByRole('link', { name: /Post a job/ })).toHaveAttribute('href', '/jobs/new');
    expect(screen.getByRole('link', { name: /My posted jobs/ })).toHaveAttribute('href', '/employer/jobs');
    expect(screen.getByRole('link', { name: /Recommended workers/ })).toHaveAttribute('href', '/employer/jobs');
    expect(screen.getByRole('link', { name: /Received applications/ })).toHaveAttribute('href', '/employer/applications');
    expect(screen.getByRole('link', { name: /Sent invitations/ })).toHaveAttribute('href', '/employer/invitations');
    expect(screen.getByRole('link', { name: /Employer profile/ })).toHaveAttribute('href', '/profiles/employer');
    expect(screen.queryByRole('link', { name: /My applications/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /My invitations/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Worker profile/ })).not.toBeInTheDocument();
  });

  it('shows personalized recommended jobs on the worker dashboard', async () => {
    renderDashboard(['worker']);

    const recommendations = screen.getByRole('region', { name: 'Recommended jobs' });
    expect(await within(recommendations).findByRole('heading', { name: 'Recommended jobs' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Warehouse assistant' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Apply' })).toHaveAttribute('href', '/jobs/recommended-job');
    expect(screen.getByRole('link', { name: 'View all recommendations' })).toHaveAttribute('href', '/jobs/recommended');
  });

  it('keeps both role navigation groups available to dual-capability accounts', () => {
    renderDashboard(['worker', 'employer']);

    expect(screen.getByRole('link', { name: /My applications/ })).toHaveAttribute('href', '/applications');
    expect(screen.getByRole('link', { name: /Received applications/ })).toHaveAttribute('href', '/employer/applications');
  });
});
