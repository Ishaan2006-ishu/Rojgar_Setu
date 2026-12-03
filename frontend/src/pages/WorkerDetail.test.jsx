import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthContext } from '../auth/auth-context.js';
import { getWorker } from '../api/discovery.js';
import { invitationsApi } from '../services/invitations.js';
import { jobsApi } from '../services/jobs.js';
import WorkerDetail from './WorkerDetail.jsx';

vi.mock('../api/discovery.js', () => ({ getWorker: vi.fn() }));
vi.mock('../services/invitations.js', () => ({
  invitationsApi: { send: vi.fn() },
}));
vi.mock('../services/jobs.js', () => ({
  jobsApi: { listMine: vi.fn() },
}));

describe('WorkerDetail invitation journey', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('sends an invitation for the selected open requirement and worker profile', async () => {
    getWorker.mockResolvedValue({
      worker: {
        _id: 'worker-profile-1',
        occupation: 'Painter',
        skills: ['Painting'],
        experienceYears: 4,
        availability: [],
        location: {},
      },
    });
    jobsApi.listMine.mockResolvedValue({
      data: [{ _id: 'requirement-1', title: 'Paint the community hall', status: 'open' }],
      meta: { totalPages: 1 },
    });
    invitationsApi.send.mockResolvedValue({ _id: 'invitation-1' });

    render(
      <AuthContext.Provider value={{ token: 'access-token', user: { capabilities: ['employer'] } }}>
        <MemoryRouter initialEntries={['/discovery/worker-profile-1']}>
          <Routes>
            <Route path="/discovery/:id" element={<WorkerDetail />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    fireEvent.change(await screen.findByLabelText('Job requirement'), {
      target: { value: 'requirement-1' },
    });
    fireEvent.change(screen.getByLabelText('Invitation message (optional)'), {
      target: { value: 'We would like to invite you.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }));

    await waitFor(() => {
      expect(invitationsApi.send).toHaveBeenCalledWith(
        'access-token',
        'requirement-1',
        {
          workerProfileId: 'worker-profile-1',
          message: 'We would like to invite you.',
        },
      );
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Invitation sent successfully.');
  });
});
