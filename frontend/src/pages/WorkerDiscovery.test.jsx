import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthContext } from '../auth/auth-context.js';
import { searchWorkers } from '../api/discovery.js';
import WorkerDiscovery from './WorkerDiscovery.jsx';

vi.mock('../api/discovery.js', () => ({
  searchWorkers: vi.fn(),
}));

const worker = {
  _id: 'worker-id',
  occupation: 'Electrician',
  skills: ['Wiring', 'Repairs'],
  experienceYears: 5,
  expectedCompensation: { min: 500, max: 900, currency: 'INR', unit: 'day' },
  availability: [{ dayOfWeek: 2, start: '09:00', end: '17:00' }],
  location: { area: 'Central', city: 'Delhi' },
};

function renderDiscovery() {
  return render(
    <AuthContext.Provider
      value={{
        user: { capabilities: ['employer'] },
        token: 'access-token',
      }}
    >
      <MemoryRouter initialEntries={['/discovery']}>
        <Routes>
          <Route path="/discovery" element={<WorkerDiscovery />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('worker discovery page', () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.clearAllMocks();
    searchWorkers.mockResolvedValue({
      workers: [worker],
      total: 1,
      page: 1,
      limit: 10,
    });
  });

  it('loads public worker summaries and submits combined filters', async () => {
    renderDiscovery();

    expect(await screen.findByRole('heading', { name: 'Electrician' })).toBeInTheDocument();
    expect(screen.getByText('Central · Delhi')).toBeInTheDocument();
    expect(screen.getByText('Tue')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Occupation'), {
      target: { value: 'Electrician' },
    });
    fireEvent.change(screen.getByLabelText('Skills'), {
      target: { value: 'Wiring, Repairs' },
    });
    fireEvent.change(screen.getByLabelText('Location'), {
      target: { value: 'Delhi' },
    });
    fireEvent.change(screen.getByLabelText('Minimum experience (years)'), {
      target: { value: '2' },
    });
    fireEvent.change(screen.getByLabelText('Availability day (0-6) or range (0-6)'), {
      target: { value: '1-5' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search workers' }));

    await waitFor(() => {
      expect(searchWorkers).toHaveBeenLastCalledWith('access-token', {
        occupation: 'Electrician',
        skills: 'Wiring, Repairs',
        location: 'Delhi',
        minExperience: '2',
        availability: '1-5',
        page: 1,
        limit: 10,
      });
    });
  });

  it('shows an access message for accounts without employer capability', async () => {
    render(
      <AuthContext.Provider
        value={{ user: { capabilities: ['worker'] }, token: 'access-token' }}
      >
        <MemoryRouter initialEntries={['/discovery']}>
          <Routes>
            <Route path="/discovery" element={<WorkerDiscovery />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Worker discovery is available to employer accounts.',
    );
    expect(searchWorkers).not.toHaveBeenCalled();
  });
});
