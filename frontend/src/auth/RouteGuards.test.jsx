import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from './auth-context.js';
import { CapabilityRoute } from './RouteGuards.jsx';
import { DashboardPage } from '../pages/DashboardPage.jsx';

function renderWithUser(user, component) {
  return render(
    <AuthContext.Provider
      value={{
        status: 'authenticated',
        user,
        token: 'test-token',
        login: vi.fn(),
        logout: vi.fn(),
      }}
    >
      {component}
    </AuthContext.Provider>,
  );
}

describe('capability routing and dashboard navigation', () => {
  it('redirects a user without the required capability to the dashboard', () => {
    renderWithUser(
      { capabilities: ['worker'] },
      <MemoryRouter initialEntries={['/employer/hirings']}>
        <Routes>
          <Route element={<CapabilityRoute capability="employer" />}>
            <Route path="/employer/hirings" element={<p>Employer hiring page</p>} />
          </Route>
          <Route path="/dashboard" element={<p>Dashboard home</p>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Dashboard home')).toBeInTheDocument();
    expect(screen.queryByText('Employer hiring page')).not.toBeInTheDocument();
  });

  it('shows hiring, application, and invitation links for each available capability', () => {
    renderWithUser(
      {
        name: 'Test user',
        email: 'test@example.com',
        capabilities: ['employer', 'worker'],
      },
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: /Manage hiring offers and active work agreements/ })).toHaveAttribute(
      'href',
      '/employer/hirings',
    );
    expect(screen.getByRole('link', { name: /Review applicants for your posted jobs/ })).toHaveAttribute(
      'href',
      '/employer/applications',
    );
    expect(screen.getByRole('link', { name: /Track responses to the workers you invited/ })).toHaveAttribute(
      'href',
      '/employer/invitations',
    );
    expect(screen.getByRole('link', { name: /Track submitted applications and their status/ })).toHaveAttribute(
      'href',
      '/applications',
    );
    expect(screen.getByRole('link', { name: /Review and respond to employer invitations/ })).toHaveAttribute(
      'href',
      '/invitations',
    );
    expect(screen.getByRole('link', { name: /Review offers and track your active agreements/ })).toHaveAttribute(
      'href',
      '/hirings',
    );
    expect(screen.getByRole('link', { name: /Open jobs ranked by how well they match your profile/ })).toHaveAttribute(
      'href',
      '/jobs/recommended',
    );
    expect(screen.getByRole('link', { name: /Search open requirements by occupation, location, or keywords/ })).toHaveAttribute(
      'href',
      '/jobs/discover',
    );
  });
});
