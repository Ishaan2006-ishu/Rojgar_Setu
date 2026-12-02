import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import ApplicationStatusBadge from './ApplicationStatusBadge.jsx';
import InvitationStatusBadge from './InvitationStatusBadge.jsx';

describe('status badges', () => {
  afterEach(cleanup);

  it('renders every supported application status with an accessible label', () => {
    const statuses = ['pending', 'accepted', 'rejected', 'withdrawn'];

    render(
      <div>
        {statuses.map((status) => <ApplicationStatusBadge key={status} status={status} />)}
      </div>,
    );

    for (const status of statuses) {
      const label = status.charAt(0).toUpperCase() + status.slice(1);
      expect(screen.getByLabelText(`Application status: ${label}`)).toHaveTextContent(label);
    }
  });

  it('includes the backend cancellation status for invitations', () => {
    render(<InvitationStatusBadge status="cancelled" />);

    expect(screen.getByLabelText('Invitation status: Cancelled')).toHaveClass('bg-[#f5f8f6]');
  });

  it('renders an unknown status with a neutral visual style', () => {
    render(<ApplicationStatusBadge status="awaiting_review" />);

    expect(screen.getByLabelText('Application status: Awaiting review')).toHaveClass('text-[#53675d]');
  });
});
