import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import InvitationCard from './InvitationCard.jsx';

const pendingInvitation = {
  _id: 'invitation-1',
  status: 'pending',
  message: 'We would like to discuss this opportunity with you.',
  createdAt: '2026-04-10T09:00:00.000Z',
  requirement: {
    title: 'Paint community hall',
    occupation: 'Painter',
    description: 'Prepare and paint the interior.',
    workLocation: { area: 'Central', city: 'Pune' },
  },
};

describe('InvitationCard', () => {
  afterEach(cleanup);

  it('shows received invitation details and confirms before accepting', () => {
    const onAccept = vi.fn();
    const onReject = vi.fn();
    render(
      <InvitationCard
        invitation={pendingInvitation}
        role="worker"
        employer={{ displayName: 'Local Works', businessCategory: 'Construction', location: { city: 'Pune' } }}
        onAccept={onAccept}
        onReject={onReject}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Paint community hall' })).toBeInTheDocument();
    expect(screen.getByText('Local Works')).toBeInTheDocument();
    expect(screen.getByText('Prepare and paint the interior.')).toBeInTheDocument();
    expect(screen.getByText(pendingInvitation.message)).toBeInTheDocument();
    expect(screen.getByText('Received')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(onAccept).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Accept invitation' }));
    expect(onAccept).toHaveBeenCalledWith(pendingInvitation);
  });

  it('shows employer sent-invitation details without worker response actions', () => {
    render(
      <InvitationCard
        invitation={{ ...pendingInvitation, requirement: 'requirement-id' }}
        role="employer"
        requirement={{ title: 'Paint community hall' }}
        worker={{ displayName: 'Asha Worker', occupation: 'Painter' }}
        onAccept={vi.fn()}
        onReject={vi.fn()}
      />,
    );

    expect(screen.getByText('Asha Worker')).toBeInTheDocument();
    expect(screen.getByText('Painter')).toBeInTheDocument();
    expect(screen.getByText('Sent')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reject' })).not.toBeInTheDocument();
  });

  it('disables response actions while processing and hides them after a decision', () => {
    const props = {
      invitation: pendingInvitation,
      role: 'worker',
      onAccept: vi.fn(),
      onReject: vi.fn(),
    };
    const { rerender } = render(
      <InvitationCard {...props} isProcessing />,
      { wrapper: MemoryRouter },
    );

    expect(screen.getByRole('button', { name: 'Accept' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reject' })).toBeDisabled();

    rerender(
      <InvitationCard
        {...props}
        invitation={{ ...pendingInvitation, status: 'accepted' }}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reject' })).not.toBeInTheDocument();
  });
});
