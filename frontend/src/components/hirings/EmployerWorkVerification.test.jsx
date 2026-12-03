import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  confirmServiceCompletion,
  formatCompensation,
  reportServiceProblem,
} from '../../services/hirings.js';
import { EmployerWorkVerification } from './EmployerWorkVerification.jsx';

vi.mock('../../services/hirings.js', () => ({
  confirmServiceCompletion: vi.fn(),
  formatCompensation: vi.fn((amount, type) => `${amount} ${type}`),
  reportServiceProblem: vi.fn(),
}));

const hiring = {
  _id: 'hiring-1',
  status: 'Active',
  serviceStatus: 'AWAITING_EMPLOYER_CONFIRMATION',
  finalAgreedAmount: 1000,
  finalCompensationType: 'Fixed',
  completedAt: '2026-12-03T10:00:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  confirmServiceCompletion.mockResolvedValue({});
  reportServiceProblem.mockResolvedValue({});
});

afterEach(cleanup);

describe('EmployerWorkVerification', () => {
  it('lets the associated employer confirm worker completion', async () => {
    const onUpdated = vi.fn();
    render(
      <EmployerWorkVerification
        hiring={hiring}
        role="employer"
        token="verification-test-token"
        onUpdated={onUpdated}
      />,
    );

    expect(screen.getByText('Awaiting employer confirmation')).toBeInTheDocument();
    expect(formatCompensation).toHaveBeenCalledWith(1000, 'Fixed');
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Work Completed' }));

    await waitFor(() => {
      expect(confirmServiceCompletion).toHaveBeenCalledWith(
        'verification-test-token',
        'hiring-1',
      );
    });
    expect(onUpdated).toHaveBeenCalledOnce();
    expect(await screen.findByText('Work completion confirmed.')).toBeInTheDocument();
  });

  it('records a problem and does not offer employer actions to the worker', async () => {
    const onUpdated = vi.fn();
    const { rerender } = render(
      <EmployerWorkVerification
        hiring={hiring}
        role="employer"
        token="verification-test-token"
        onUpdated={onUpdated}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Report a Problem' }));
    fireEvent.change(screen.getByLabelText('Describe the problem'), {
      target: { value: 'The repair is incomplete.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit problem' }));

    await waitFor(() => {
      expect(reportServiceProblem).toHaveBeenCalledWith(
        'verification-test-token',
        'hiring-1',
        'The repair is incomplete.',
      );
    });
    expect(onUpdated).toHaveBeenCalledOnce();

    rerender(
      <EmployerWorkVerification
        hiring={hiring}
        role="worker"
        token="verification-test-token"
      />,
    );
    expect(screen.queryByRole('button', { name: 'Confirm Work Completed' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Report a Problem' })).not.toBeInTheDocument();
  });
});
