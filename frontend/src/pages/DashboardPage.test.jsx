import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../auth/auth-context.js';
import { DashboardPage } from './DashboardPage.jsx';

function renderDashboard(capabilities) {
  return render(
    <AuthContext.Provider value={{
      logout: vi.fn(),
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
    expect(screen.getByRole('link', { name: /Received applications/ })).toHaveAttribute('href', '/employer/applications');
    expect(screen.getByRole('link', { name: /Sent invitations/ })).toHaveAttribute('href', '/employer/invitations');
    expect(screen.getByRole('link', { name: /Employer profile/ })).toHaveAttribute('href', '/profiles/employer');
    expect(screen.queryByRole('link', { name: /My applications/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /My invitations/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Worker profile/ })).not.toBeInTheDocument();
  });

  it('keeps both role navigation groups available to dual-capability accounts', () => {
    renderDashboard(['worker', 'employer']);

    expect(screen.getByRole('link', { name: /My applications/ })).toHaveAttribute('href', '/applications');
    expect(screen.getByRole('link', { name: /Received applications/ })).toHaveAttribute('href', '/employer/applications');
  });
});
