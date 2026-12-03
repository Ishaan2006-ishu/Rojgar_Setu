import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../auth/auth-context.js';
import { invitationsApi } from '../services/invitations.js';
import WorkerInvitationsPage from './WorkerInvitationsPage.jsx';

vi.mock('../services/invitations.js', () => ({
  INVITATION_STATUS: {
    PENDING: 'pending',
    ACCEPTED: 'accepted',
    REJECTED: 'rejected',
    CANCELLED: 'cancelled',
  },
  invitationsApi: {
    listReceived: vi.fn(),
    accept: vi.fn(),
    reject: vi.fn(),
  },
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
    workLocation: { area: 'Central', city: 'Pune' },
  },
};

function response(data, totalPages = 1) {
  return {
    data,
    meta: { page: 1, limit: 50, total: data.length, totalPages },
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
        <WorkerInvitationsPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('WorkerInvitationsPage', () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.clearAllMocks();
    invitationsApi.listReceived.mockResolvedValue(response([pendingInvitation]));
    invitationsApi.accept.mockResolvedValue({ ...pendingInvitation, status: 'accepted' });
    invitationsApi.reject.mockResolvedValue({ ...pendingInvitation, status: 'rejected' });
  });

  it('fetches all pages and filters invitations by status locally', async () => {
    const acceptedInvitation = { ...pendingInvitation, _id: 'invitation-2', status: 'accepted' };
    invitationsApi.listReceived
      .mockResolvedValueOnce(response([pendingInvitation], 2))
      .mockResolvedValueOnce(response([acceptedInvitation], 2));
    renderPage();

    expect(await screen.findAllByText(pendingInvitation.message)).toHaveLength(2);
    expect(await screen.findAllByText('Invitation received')).toHaveLength(2);
    expect(invitationsApi.listReceived).toHaveBeenNthCalledWith(
      1,
      'access-token',
      { page: 1, limit: 50 },
    );
    expect(invitationsApi.listReceived).toHaveBeenNthCalledWith(
      2,
      'access-token',
      { page: 2, limit: 50 },
    );

    fireEvent.click(screen.getByRole('button', { name: 'Accepted' }));
    expect(await screen.findByLabelText('Invitation status: Accepted')).toBeInTheDocument();
    expect(screen.queryByLabelText('Invitation status: Pending')).not.toBeInTheDocument();
  });

  it('updates status and shows success after accepting a pending invitation', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Paint community hall' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    fireEvent.click(screen.getByRole('button', { name: 'Accept invitation' }));

    expect(await screen.findByLabelText('Invitation status: Accepted')).toBeInTheDocument();
    expect(invitationsApi.accept).toHaveBeenCalledWith('access-token', 'invitation-1');
    expect(screen.getByRole('status')).toHaveTextContent('Invitation for Paint community hall accepted.');
    expect(screen.queryByRole('button', { name: 'Reject' })).not.toBeInTheDocument();
  });

  it('shows an action error when rejecting fails and allows retrying the list', async () => {
    invitationsApi.reject.mockRejectedValue({
      response: { data: { error: { message: 'Invitation has expired' } } },
    });
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Paint community hall' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reject invitation' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invitation has expired');
    expect(invitationsApi.reject).toHaveBeenCalledWith('access-token', 'invitation-1');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Paint community hall' })).toBeInTheDocument();
  });

  it('shows an empty state when no invitations have been received', async () => {
    invitationsApi.listReceived.mockResolvedValue(response([]));
    renderPage();

    expect(await screen.findByRole('heading', { name: 'No invitations yet' })).toBeInTheDocument();
  });

  it('renders a retryable loading error', async () => {
    invitationsApi.listReceived
      .mockRejectedValueOnce({ response: { data: { error: { message: 'Invitations unavailable' } } } })
      .mockResolvedValueOnce(response([pendingInvitation]));
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Invitations unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Paint community hall' })).toBeInTheDocument();
  });

  it('shows worker access feedback without fetching invitations', () => {
    renderPage({ capabilities: ['employer'] });

    expect(screen.getByRole('heading', { name: 'Worker access required' })).toBeInTheDocument();
    expect(invitationsApi.listReceived).not.toHaveBeenCalled();
  });
});
