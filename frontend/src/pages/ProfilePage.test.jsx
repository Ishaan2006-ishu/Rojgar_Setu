import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../auth/auth-context.js';
import { employerProfileApi, workerProfileApi } from '../api/profiles.js';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProfilePage } from './ProfilePage.jsx';

vi.mock('../api/profiles.js', () => ({
  employerProfileApi: {
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  workerProfileApi: {
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
}));

function renderProfile(kind, { refreshUser = vi.fn() } = {}) {
  const path = `/profiles/${kind}`;
  return {
    ...render(
    <AuthContext.Provider
      value={{ user: { email: 'person@example.com' }, token: 'access-token', refreshUser }}
    >
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={path} element={<ProfilePage kind={kind} />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
    ),
    refreshUser,
  };
}

function enterValue(label, value) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function submitProfile() {
  fireEvent.submit(screen.getByRole('button', { name: /create profile/i }).closest('form'));
}

describe('profile pages', () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.clearAllMocks();
    workerProfileApi.get.mockRejectedValue({ response: { status: 404 } });
    employerProfileApi.get.mockRejectedValue({ response: { status: 404 } });
  });

  it('creates a worker profile with validated coordinates and skills', async () => {
    const refreshUser = vi.fn().mockResolvedValue({ capabilities: ['worker'] });
    workerProfileApi.create.mockResolvedValue({
      occupation: 'Painter',
      skills: ['Painting'],
      location: { coordinates: [72.8, 19.1] },
    });
    renderProfile('worker', { refreshUser });

    await screen.findByLabelText('Occupation');
    enterValue('Occupation', 'Painter');
    enterValue('Skills (comma-separated)', 'Painting');
    enterValue('Longitude', '72.8');
    enterValue('Latitude', '19.1');
    submitProfile();

    await waitFor(() => expect(workerProfileApi.create).toHaveBeenCalledOnce());
    expect(workerProfileApi.create).toHaveBeenCalledWith(
      'access-token',
      expect.objectContaining({
        occupation: 'Painter',
        skills: ['Painting'],
        location: { type: 'Point', coordinates: [72.8, 19.1] },
      }),
    );
    expect(refreshUser).toHaveBeenCalledOnce();
    expect(await screen.findByText('Worker profile saved successfully.')).toBeInTheDocument();
  });

  it('prevents worker submission without valid coordinates', async () => {
    renderProfile('worker');
    await screen.findByLabelText('Occupation');

    enterValue('Occupation', 'Painter');
    enterValue('Skills (comma-separated)', 'Painting');
    enterValue('Longitude', '181');
    enterValue('Latitude', '19.1');
    submitProfile();

    expect(await screen.findByText('Longitude must be between -180 and 180.')).toBeInTheDocument();
    expect(workerProfileApi.create).not.toHaveBeenCalled();
  });

  it('allows an employer profile without location coordinates', async () => {
    employerProfileApi.create.mockResolvedValue({
      employerType: 'individual',
      displayName: 'Local team',
      status: 'active',
    });
    renderProfile('employer');
    await screen.findByLabelText('Display name');

    enterValue('Display name', 'Local team');
    submitProfile();

    await waitFor(() => expect(employerProfileApi.create).toHaveBeenCalledOnce());
    const [, payload] = employerProfileApi.create.mock.calls[0];
    expect(payload.displayName).toBe('Local team');
    expect(payload).not.toHaveProperty('location');
  });

  it('resets profile state when switching roles and shows the create form after a 404', async () => {
    let rejectEmployerGet;
    workerProfileApi.get.mockResolvedValue({
      occupation: 'Painter',
      skills: ['Painting'],
      location: { coordinates: [72.8, 19.1] },
    });
    employerProfileApi.get.mockImplementation(() => new Promise((resolve, reject) => {
      rejectEmployerGet = reject;
    }));
    render(
      <AuthContext.Provider
        value={{ user: { email: 'person@example.com' }, token: 'access-token' }}
      >
        <MemoryRouter initialEntries={['/profiles/worker']}>
          <Routes>
            <Route path="/profiles/worker" element={<ProfilePage kind="worker" />} />
            <Route path="/profiles/employer" element={<ProfilePage kind="employer" />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(await screen.findByText('Painter')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Employer' }));

    await waitFor(() => expect(employerProfileApi.get).toHaveBeenCalledOnce());
    expect(screen.getByRole('status', { name: 'Loading profile' })).toBeInTheDocument();
    expect(screen.queryByText('Painter')).not.toBeInTheDocument();
    rejectEmployerGet({ response: { status: 404 } });
    expect(await screen.findByLabelText('Display name')).toHaveValue('');
    expect(screen.getByRole('heading', { name: 'Create your employer profile' })).toBeInTheDocument();
    expect(employerProfileApi.get).toHaveBeenCalledOnce();
  });
});
