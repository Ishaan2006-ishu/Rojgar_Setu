import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ApplicationCard from './ApplicationCard.jsx';
import ApplicationDetailsModal from './ApplicationDetailsModal.jsx';

const pendingApplication = {
  _id: 'application-1',
  status: 'pending',
  message: 'I have relevant experience.',
  createdAt: '2026-04-10T09:00:00.000Z',
  updatedAt: '2026-04-11T09:00:00.000Z',
  requirement: {
    title: 'Paint community hall',
    occupation: 'Painter',
    schedule: { startAt: '2026-05-01T08:00:00.000Z', durationHours: 8 },
    pricing: { method: 'fixed', amount: 5000, currency: 'INR', unit: 'per_job' },
    workLocation: { area: 'Central', city: 'Pune' },
  },
};

describe('application components', () => {
  afterEach(cleanup);

  it('shows worker application details and disables actions while busy', () => {
    const onWithdraw = vi.fn();
    const onViewDetails = vi.fn();
    render(
      <ApplicationCard
        application={pendingApplication}
        role="worker"
        employer={{ displayName: 'Local Works', location: { city: 'Pune' } }}
        isLoading
        onWithdraw={onWithdraw}
        onViewDetails={onViewDetails}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Paint community hall' })).toBeInTheDocument();
    expect(screen.getByText('Local Works')).toBeInTheDocument();
    expect(screen.getByText('Applied')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Withdraw' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'View Details' })).toBeDisabled();
  });

  it('shows employer applicant details and review actions only for pending applications', () => {
    const onAccept = vi.fn();
    const onReject = vi.fn();
    const { rerender } = render(
      <ApplicationCard
        application={{ ...pendingApplication, requirement: 'requirement-id', worker: { occupation: 'Painter', experienceYears: 5 } }}
        requirement={{ title: 'Paint community hall' }}
        role="employer"
        onAccept={onAccept}
        onReject={onReject}
        onViewDetails={vi.fn()}
      />,
      { wrapper: MemoryRouter },
    );

    expect(screen.getByText('5 years experience')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    expect(onAccept).toHaveBeenCalledWith(expect.objectContaining({ status: 'pending' }));

    rerender(
      <ApplicationCard
        application={{ ...pendingApplication, status: 'accepted' }}
        role="employer"
        onAccept={onAccept}
        onReject={onReject}
        onViewDetails={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reject' })).not.toBeInTheDocument();
  });

  it('shows application details, profile summary, message, and role actions in the modal', () => {
    const onClose = vi.fn();
    const onAccept = vi.fn();
    render(
      <ApplicationDetailsModal
        isOpen
        application={pendingApplication}
        role="employer"
        worker={{
          occupation: 'Painter',
          experienceYears: 5,
          skills: ['Painting', 'Preparation'],
          location: { area: 'West', city: 'Pune' },
        }}
        onClose={onClose}
        onAccept={onAccept}
        onReject={vi.fn()}
      />,
    );

    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('I have relevant experience.')).toBeInTheDocument();
    expect(screen.getByText(/₹5,000/)).toBeInTheDocument();
    expect(screen.getByText('Painting, Preparation')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
    expect(onAccept).toHaveBeenCalledWith(pendingApplication);
  });

  it('closes the details modal with Escape or a backdrop click', () => {
    const onClose = vi.fn();
    const { container } = render(
      <ApplicationDetailsModal
        isOpen
        application={pendingApplication}
        role="worker"
        onClose={onClose}
      />,
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();

    fireEvent.mouseDown(container.firstChild);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
