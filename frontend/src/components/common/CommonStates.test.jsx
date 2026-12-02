import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ConfirmationDialog from './ConfirmationDialog.jsx';
import EmptyState from './EmptyState.jsx';
import ErrorState from './ErrorState.jsx';
import LoadingState from './LoadingState.jsx';

describe('common state components', () => {
  afterEach(cleanup);

  it('announces loading and supports a custom message', () => {
    render(<LoadingState message="Loading applications..." />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading applications...');
  });

  it('renders the empty state action slot when provided', () => {
    render(
      <EmptyState
        title="No applications"
        description="Applications you submit will appear here."
        action={<button type="button">Browse jobs</button>}
      />,
    );

    expect(screen.getByRole('heading', { name: 'No applications' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Browse jobs' })).toBeInTheDocument();
  });

  it('shows an error and invokes the optional retry action', () => {
    const onRetry = vi.fn();
    render(<ErrorState message="Network unavailable" onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Network unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('confirms, cancels, and dismisses with Escape', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmationDialog
        isOpen
        title="Withdraw application?"
        message="This action cannot be undone."
        confirmLabel="Withdraw"
        variant="danger"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }));
    expect(onConfirm).toHaveBeenCalledOnce();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('does not render a closed dialog or allow dismissal while confirming', () => {
    const onCancel = vi.fn();
    const { rerender } = render(
      <ConfirmationDialog isOpen={false} title="Confirm" message="Continue?" onCancel={onCancel} />,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    rerender(
      <ConfirmationDialog
        isOpen
        isLoading
        title="Confirm"
        message="Continue?"
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />,
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled();
  });
});
