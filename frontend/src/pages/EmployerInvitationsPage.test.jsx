import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../auth/auth-context.js';
import { invitationsApi } from '../services/invitations.js';
import { getEmployerHirings } from '../services/hirings.js';
import EmployerInvitationsPage from './EmployerInvitationsPage.jsx';

vi.mock('../services/invitations.js', () => ({
  INVITATION_STATUS: {
    PENDING: 'pending',
    ACCEPTED: 'accepted',
    REJECTED: 'rejected',
    CANCELLED: 'cancelled',
  },
  invitationsApi: {
    listSent: vi.fn(),
  },
}));

vi.mock('../services/hirings.js', () => ({
  COMPENSATION_TYPES: ['Hourly', 'Daily', 'Monthly', 'Fixed'],
  createHiring: vi.fn(),
  getEmployerHirings: vi.fn(),
}));

const pendingInvitation = {
  _id: 'invitation-1',
  status: 'pending',
  message: 'We would like to invite you to this job.',
  createdAt: '2026-04-10T09:00:00.000Z',
  requirement: {
    _id: 'requirement-1',
    title: 'Paint community hall',
    occupation: 'Painter',
    description: 'Prepare and paint the interior.',
  },
  workerProfile: {
    name: 'Asha Rao',
    occupation: 'Painter',
    experienceYears: 5,
  },
};

function response(data, totalPages = 1) {
  return {
    data,
    meta: { page: 1, limit: 50, total: data.length, totalPages },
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
        <EmployerInvitationsPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('EmployerInvitationsPage', () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.clearAllMocks();
    invitationsApi.listSent.mockResolvedValue(response([pendingInvitation]));
    getEmployerHirings.mockResolvedValue(response([]));
  });

  it('fetches all sent invitations and filters them locally', async () => {
    const acceptedInvitation = {
      ...pendingInvitation,
      _id: 'invitation-2',
      status: 'accepted',
      workerProfile: { ...pendingInvitation.workerProfile, name: 'Ravi Singh' },
    };
    invitationsApi.listSent
      .mockResolvedValueOnce(response([pendingInvitation], 2))
      .mockResolvedValueOnce(response([acceptedInvitation], 2));
    renderPage();

    expect(await screen.findByText('Asha Rao')).toBeInTheDocument();
    expect(screen.getAllByText('Invitation sent')).toHaveLength(2);
    expect(invitationsApi.listSent).toHaveBeenNthCalledWith(
      1,
      'access-token',
      { page: 1, limit: 50 },
    );
    expect(invitationsApi.listSent).toHaveBeenNthCalledWith(
      2,
      'access-token',
      { page: 2, limit: 50 },
    );

    fireEvent.click(screen.getByRole('button', { name: 'Accepted' }));
    expect(screen.getByText('Ravi Singh')).toBeInTheDocument();
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument();
  });

  it('shows retryable errors, an empty state, and employer access feedback', async () => {
    invitationsApi.listSent
      .mockRejectedValueOnce({ response: { data: { error: { message: 'Invitations unavailable' } } } })
      .mockResolvedValueOnce(response([]));
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Invitations unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'No invitations sent yet' })).toBeInTheDocument();

    cleanup();
    vi.clearAllMocks();
    renderPage({ capabilities: ['worker'] });
    expect(screen.getByRole('heading', { name: 'Employer access required' })).toBeInTheDocument();
    expect(invitationsApi.listSent).not.toHaveBeenCalled();
  });

  it('offers hiring for accepted invitations and guards existing offers', async () => {
    const acceptedInvitation = {
      ...pendingInvitation,
      status: 'accepted',
      workerProfile: { ...pendingInvitation.workerProfile, _id: 'worker-1' },
    };
    invitationsApi.listSent.mockResolvedValue(response([acceptedInvitation]));
    renderPage();

    expect(await screen.findByRole('button', { name: 'Initiate hiring' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Initiate hiring' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Create offer for Asha Rao');

    cleanup();
    getEmployerHirings.mockResolvedValue(response([{
      _id: 'hiring-1',
      invitationId: 'invitation-1',
      status: 'Pending',
    }]));
    renderPage();
    expect(await screen.findByText('Hiring offer already created')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Initiate hiring' })).not.toBeInTheDocument();
  });
});
