import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { HiringOfferForm } from '../components/hirings/HiringOfferForm.jsx';
import { HiringNegotiation } from '../components/hirings/HiringNegotiation.jsx';
import { EmployerApplicationsPage } from './EmployerApplicationsPage.jsx';
import { EmployerHiringsPage } from './EmployerHiringsPage.jsx';
import { EmployerInvitationsPage } from './EmployerInvitationsPage.jsx';
import { WorkerHiringsPage } from './WorkerHiringsPage.jsx';

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  createHiring: vi.fn(),
  getEmployerHirings: vi.fn(),
  getWorkerHirings: vi.fn(),
  getHiringById: vi.fn(),
  respondToHiring: vi.fn(),
  updateHiringStatus: vi.fn(),
  markServiceCompleted: vi.fn(),
  confirmServiceCompletion: vi.fn(),
  reportServiceProblem: vi.fn(),
  getNegotiationHistory: vi.fn(),
  submitCounteroffer: vi.fn(),
  respondToNegotiationOffer: vi.fn(),
  listMine: vi.fn(),
  listForRequirement: vi.fn(),
  listSent: vi.fn(),
}));

vi.mock('../auth/useAuth.js', () => ({ useAuth: mocks.useAuth }));
vi.mock('../services/hirings.js', () => ({
  COMPENSATION_TYPES: ['Hourly', 'Daily', 'Monthly', 'Fixed'],
  HIRING_STATUSES: ['Pending', 'Accepted', 'Rejected', 'Active', 'Completed', 'Cancelled'],
  createHiring: mocks.createHiring,
  formatCompensation: (amount, type) => `INR ${amount} / ${type}`,
  getEmployerHirings: mocks.getEmployerHirings,
  getWorkerHirings: mocks.getWorkerHirings,
  getHiringById: mocks.getHiringById,
  respondToHiring: mocks.respondToHiring,
  updateHiringStatus: mocks.updateHiringStatus,
  markServiceCompleted: mocks.markServiceCompleted,
  confirmServiceCompletion: mocks.confirmServiceCompletion,
  reportServiceProblem: mocks.reportServiceProblem,
  getNegotiationHistory: mocks.getNegotiationHistory,
  submitCounteroffer: mocks.submitCounteroffer,
  respondToNegotiationOffer: mocks.respondToNegotiationOffer,
}));
vi.mock('../services/jobs.js', () => ({
  jobsApi: { listMine: mocks.listMine },
}));
vi.mock('../services/applications.js', () => ({
  APPLICATION_STATUS: {
    PENDING: 'pending',
    ACCEPTED: 'accepted',
    REJECTED: 'rejected',
    WITHDRAWN: 'withdrawn',
  },
  applicationsApi: {
    listForRequirement: mocks.listForRequirement,
    updateStatus: vi.fn(),
  },
}));
vi.mock('../services/invitations.js', () => ({
  INVITATION_STATUS: {
    PENDING: 'pending',
    ACCEPTED: 'accepted',
    REJECTED: 'rejected',
    CANCELLED: 'cancelled',
  },
  invitationsApi: {
    listSent: mocks.listSent,
    respond: vi.fn(),
  },
}));

const token = 'workflow-test-token';

function renderInRouter(component) {
  return render(<MemoryRouter>{component}</MemoryRouter>);
}

function hiringRecord(id, status, title = `${status} agreement`) {
  return {
    _id: id,
    status,
    title,
    employerId: { name: 'Local Employer' },
    workerId: { _id: `worker-${id}`, occupation: 'Gardener', userId: { name: 'Worker' } },
    compensationAmount: 500,
    compensationType: 'Daily',
    workDuration: '2 weeks',
    startDate: '2026-01-10T00:00:00.000Z',
    endDate: '2026-01-24T00:00:00.000Z',
    terms: 'Use non-toxic products.',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
  };
}

function setOfferFields({
  title = 'Garden maintenance',
  amount = '500',
  type = 'Daily',
  startDate = '2026-02-01',
  endDate = '',
} = {}) {
  fireEvent.change(screen.getByLabelText('Job / Service Title'), {
    target: { value: title },
  });
  fireEvent.change(screen.getByLabelText('Compensation Amount'), {
    target: { value: amount },
  });
  fireEvent.change(screen.getByLabelText('Compensation Type'), {
    target: { value: type },
  });
  fireEvent.change(screen.getByLabelText('Job Duration'), {
    target: { value: '10 days' },
  });
  fireEvent.change(screen.getByLabelText('Working Hours'), {
    target: { value: '9 AM - 5 PM' },
  });
  fireEvent.change(screen.getByLabelText('Weekly Off'), {
    target: { value: 'Sunday' },
  });
  fireEvent.change(screen.getByLabelText('Start Date'), {
    target: { value: startDate },
  });
  fireEvent.change(screen.getByLabelText('End Date (optional)'), {
    target: { value: endDate },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.useAuth.mockReturnValue({
    token,
    user: { capabilities: ['employer', 'worker'] },
  });
  mocks.getEmployerHirings.mockResolvedValue({ data: [], meta: { totalPages: 1 } });
  mocks.getWorkerHirings.mockResolvedValue({ data: [], meta: { totalPages: 1 } });
  mocks.getNegotiationHistory.mockResolvedValue({ offers: [] });
});

afterEach(cleanup);

describe('HiringOfferForm', () => {
  const formProps = {
    isOpen: true,
    worker: { id: 'worker-1', displayName: 'Sam Worker' },
    applicationId: 'application-1',
    onClose: vi.fn(),
    onSuccess: vi.fn(),
  };

  it('validates required fields and rejects non-positive compensation', async () => {
    renderInRouter(<HiringOfferForm {...formProps} />);

    fireEvent.click(screen.getByRole('button', { name: 'Create hiring offer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a job or service title.');

    fireEvent.change(screen.getByLabelText('Job / Service Title'), {
      target: { value: 'Garden maintenance' },
    });
    fireEvent.change(screen.getByLabelText('Compensation Amount'), {
      target: { value: '0' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create hiring offer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Compensation amount must be greater than 0.',
    );

    fireEvent.change(screen.getByLabelText('Compensation Amount'), {
      target: { value: '100' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create hiring offer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose a compensation type.');

    fireEvent.change(screen.getByLabelText('Compensation Type'), {
      target: { value: 'Hourly' },
    });
    fireEvent.change(screen.getByLabelText('Job Duration'), {
      target: { value: '10 days' },
    });
    fireEvent.change(screen.getByLabelText('Working Hours'), {
      target: { value: '9 AM - 5 PM' },
    });
    fireEvent.change(screen.getByLabelText('Weekly Off'), {
      target: { value: 'Sunday' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create hiring offer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose a valid start date.');
    expect(mocks.createHiring).not.toHaveBeenCalled();
  });

  it('blocks an end date earlier than the start date', async () => {
    renderInRouter(<HiringOfferForm {...formProps} />);
    setOfferFields({ startDate: '2026-02-10', endDate: '2026-02-09' });

    fireEvent.click(screen.getByRole('button', { name: 'Create hiring offer' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'End date must be on or after the start date.',
    );
    expect(mocks.createHiring).not.toHaveBeenCalled();
  });

  it('submits the valid offer payload and calls onSuccess', async () => {
    const created = hiringRecord('hiring-new', 'Pending');
    mocks.createHiring.mockResolvedValue(created);
    const onSuccess = vi.fn();
    const onClose = vi.fn();
    renderInRouter(
      <HiringOfferForm
        {...formProps}
        jobId="job-1"
        invitationId="invitation-1"
        applicationId={undefined}
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );
    setOfferFields({
      title: 'Garden maintenance',
      amount: '725.5',
      type: 'Hourly',
      startDate: '2026-02-01',
      endDate: '2026-02-10',
    });
    fireEvent.change(screen.getByLabelText('Job Duration'), {
      target: { value: '10 days' },
    });
    fireEvent.change(screen.getByLabelText('Additional Terms (optional)'), {
      target: { value: 'Bring tools.' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Create hiring offer' }));

    await waitFor(() => {
      expect(mocks.createHiring).toHaveBeenCalledWith(token, {
        title: 'Garden maintenance',
        workerId: 'worker-1',
        jobId: 'job-1',
        invitationId: 'invitation-1',
        compensationAmount: 725.5,
        compensationType: 'Hourly',
        workDuration: '10 days',
        workingHours: '9 AM - 5 PM',
        weeklyOff: 'Sunday',
        startDate: '2026-02-01',
        endDate: '2026-02-10',
        terms: 'Bring tools.',
      });
    });
    expect(onSuccess).toHaveBeenCalledWith(created);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('submits a hiring offer only once when the form is submitted repeatedly in flight', async () => {
    let resolveCreate;
    mocks.createHiring.mockReturnValue(new Promise((resolve) => {
      resolveCreate = resolve;
    }));
    renderInRouter(<HiringOfferForm {...formProps} />);
    setOfferFields();

    const form = screen.getByRole('button', { name: 'Create hiring offer' }).closest('form');
    fireEvent.submit(form);
    fireEvent.submit(form);

    await waitFor(() => expect(mocks.createHiring).toHaveBeenCalledOnce());
    resolveCreate(hiringRecord('single-offer', 'Pending'));
  });

  it('shows a safe message when the backend rejection has malformed details', async () => {
    mocks.createHiring.mockRejectedValue({
      response: { data: { error: { message: 'Invalid offer', details: [null] } } },
    });
    renderInRouter(<HiringOfferForm {...formProps} />);
    setOfferFields();

    fireEvent.submit(screen.getByRole('button', { name: 'Create hiring offer' }).closest('form'));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid offer');
  });
});

describe('HiringNegotiation', () => {
  it('shows the offer history and submits a recipient counteroffer', async () => {
    mocks.getNegotiationHistory.mockResolvedValue({
      offers: [{
        _id: 'offer-initial',
        proposedByRole: 'employer',
        proposedBy: { name: 'Local Employer' },
        compensationAmount: 500,
        compensationType: 'Daily',
        workingHours: '9 AM - 5 PM',
        weeklyOff: 'Sunday',
        jobDuration: '2 weeks',
        startDate: '2026-02-01T00:00:00.000Z',
        additionalTerms: 'Bring tools.',
        status: 'Pending',
        createdAt: '2026-01-01T00:00:00.000Z',
      }],
    });
    mocks.submitCounteroffer.mockResolvedValue({ _id: 'offer-counter' });
    const onUpdated = vi.fn();

    render(
      <HiringNegotiation
        hiring={{ _id: 'hiring-1', status: 'Pending' }}
        role="worker"
        token={token}
        onUpdated={onUpdated}
      />,
    );

    expect(await screen.findByText('Local Employer · Initial offer')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Accept latest offer' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Compensation amount'), {
      target: { value: '650' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit counteroffer' }));

    await waitFor(() => {
      expect(mocks.submitCounteroffer).toHaveBeenCalledWith(token, 'hiring-1', {
        compensationAmount: 650,
        compensationType: 'Daily',
        workingHours: '9 AM - 5 PM',
        weeklyOff: 'Sunday',
        jobDuration: '2 weeks',
        startDate: '2026-02-01',
        additionalTerms: 'Bring tools.',
      });
    });
    expect(onUpdated).toHaveBeenCalledOnce();
  });
});

describe('EmployerHiringsPage', () => {
  it('renders records, filters by status, and opens full details', async () => {
    const records = [
      hiringRecord('pending-1', 'Pending', 'Pending garden work'),
      hiringRecord('active-1', 'Active', 'Active plumbing work'),
      hiringRecord('complete-1', 'Completed', 'Completed painting work'),
    ];
    mocks.getEmployerHirings.mockResolvedValue({
      data: records,
      meta: { totalPages: 1 },
    });
    mocks.getHiringById.mockResolvedValue({
      ...records[0],
      terms: 'Use non-toxic products.',
    });

    renderInRouter(<EmployerHiringsPage />);

    expect(await screen.findByRole('heading', { name: 'Pending garden work' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Active plumbing work' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Completed painting work' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Pending' }));
    expect(screen.getByRole('heading', { name: 'Pending garden work' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Active plumbing work' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Active' }));
    expect(screen.getByRole('heading', { name: 'Active plumbing work' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Completed painting work' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Completed' }));
    expect(screen.getByRole('heading', { name: 'Completed painting work' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Pending' }));
    const card = screen.getByRole('heading', { name: 'Pending garden work' }).closest('article');
    fireEvent.click(within(card).getByRole('button', { name: /View details/ }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Pending garden work' })).toBeInTheDocument();
    expect(within(dialog).getByText('Use non-toxic products.')).toBeInTheDocument();
    expect(mocks.getHiringById).toHaveBeenCalledWith(token, 'pending-1');
  });

  it('activates an accepted hiring without allowing the employer to bypass work verification', async () => {
    const accepted = hiringRecord('accepted-1', 'Accepted', 'Lifecycle agreement');
    mocks.getEmployerHirings.mockResolvedValue({
      data: [accepted],
      meta: { totalPages: 1 },
    });
    mocks.updateHiringStatus.mockImplementation(async (_token, id, status) => ({
      ...accepted,
      _id: id,
      status,
    }));

    renderInRouter(<EmployerHiringsPage />);

    const card = (await screen.findByRole('heading', { name: 'Lifecycle agreement' })).closest('article');
    fireEvent.click(within(card).getByRole('button', { name: 'Mark active' }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Mark active' }),
    );

    await waitFor(() => {
      expect(mocks.updateHiringStatus).toHaveBeenCalledWith(token, 'accepted-1', 'Active');
    });
    expect(within(card).queryByRole('button', { name: 'Mark completed' })).not.toBeInTheDocument();
  });
});

describe('WorkerHiringsPage', () => {
  it('lets the assigned worker submit a paid active service for employer confirmation', async () => {
    const active = {
      ...hiringRecord('active-1', 'Active', 'Active plumbing work'),
      serviceStatus: 'IN_PROGRESS',
      advancePaid: true,
    };
    mocks.getWorkerHirings.mockResolvedValue({
      data: [active],
      meta: { totalPages: 1 },
    });
    mocks.markServiceCompleted.mockResolvedValue({
      ...active,
      serviceStatus: 'AWAITING_EMPLOYER_CONFIRMATION',
      completedAt: '2026-12-03T10:00:00.000Z',
    });

    renderInRouter(<WorkerHiringsPage />);

    const card = (await screen.findByRole('heading', { name: 'Active plumbing work' })).closest('article');
    fireEvent.click(within(card).getByRole('button', { name: 'Mark as Completed' }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Mark as Completed' }),
    );

    await waitFor(() => {
      expect(mocks.markServiceCompleted).toHaveBeenCalledWith(token, 'active-1');
    });
    expect(await screen.findByText('Service marked complete. Awaiting employer confirmation.')).toBeInTheDocument();
    expect(within(card).getByText(/Awaiting employer confirmation/)).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: 'Mark as Completed' })).not.toBeInTheDocument();
  });

  it('accepts and rejects pending offers and updates each status without reloading', async () => {
    const pending = [
      hiringRecord('offer-accept', 'Pending', 'Acceptable offer'),
      hiringRecord('offer-reject', 'Pending', 'Declinable offer'),
    ];
    mocks.getWorkerHirings.mockResolvedValue({
      data: pending,
      meta: { totalPages: 1 },
    });
    mocks.respondToHiring.mockImplementation(async (_token, id, decision) => ({
      ...pending.find((item) => item._id === id),
      status: decision,
    }));

    renderInRouter(<WorkerHiringsPage />);

    const acceptCard = (await screen.findByRole('heading', { name: 'Acceptable offer' })).closest('article');
    fireEvent.click(within(acceptCard).getByRole('button', { name: 'Accept offer' }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Accept offer' }),
    );
    await waitFor(() => {
      expect(mocks.respondToHiring).toHaveBeenCalledWith(token, 'offer-accept', 'Accepted');
    });
    expect(await within(acceptCard).findByText('Accepted')).toBeInTheDocument();
    expect(within(acceptCard).queryByRole('button', { name: 'Accept offer' })).not.toBeInTheDocument();

    const rejectCard = screen.getByRole('heading', { name: 'Declinable offer' }).closest('article');
    fireEvent.click(within(rejectCard).getByRole('button', { name: 'Reject offer' }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Reject offer' }),
    );
    await waitFor(() => {
      expect(mocks.respondToHiring).toHaveBeenLastCalledWith(token, 'offer-reject', 'Rejected');
    });
    expect(await within(rejectCard).findByText('Rejected')).toBeInTheDocument();
    expect(mocks.getWorkerHirings).toHaveBeenCalledOnce();
  });
});

describe('Employer application and invitation hiring initiation', () => {
  it('opens a prefilled offer from an accepted application and submits its linked IDs', async () => {
    const job = {
      _id: 'job-application',
      title: 'Garden care',
      occupation: 'Gardener',
    };
    mocks.listMine.mockResolvedValue({ data: [job], meta: { totalPages: 1 } });
    mocks.listForRequirement.mockResolvedValue({
      data: [{
        _id: 'application-1',
        status: 'accepted',
        worker: { _id: 'worker-application', occupation: 'Gardener' },
        createdAt: '2026-01-01T00:00:00.000Z',
      }],
      meta: { totalPages: 1 },
    });
    mocks.getEmployerHirings.mockResolvedValue({ data: [], meta: { totalPages: 1 } });
    mocks.createHiring.mockResolvedValue({
      ...hiringRecord('new-application-hiring', 'Pending'),
      applicationId: 'application-1',
    });

    renderInRouter(<EmployerApplicationsPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Initiate hiring' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Create offer for Worker');
    expect(screen.getByLabelText('Job / Service Title')).toHaveValue('Garden care');
    setOfferFields({ title: 'Garden care', amount: '500', type: 'Daily' });
    fireEvent.click(screen.getByRole('button', { name: 'Create hiring offer' }));

    await waitFor(() => {
      expect(mocks.createHiring).toHaveBeenCalledWith(token, expect.objectContaining({
        workerId: 'worker-application',
        jobId: 'job-application',
        applicationId: 'application-1',
      }));
    });
    expect(await screen.findByRole('link', { name: 'View hiring agreements' })).toHaveAttribute(
      'href',
      '/employer/hirings',
    );
  });

  it('opens a prefilled offer from an accepted invitation and submits its linked IDs', async () => {
    const invitation = {
      _id: 'invitation-1',
      status: 'accepted',
      workerProfile: { _id: 'worker-invitation', occupation: 'Painter' },
      requirement: {
        _id: 'job-invitation',
        title: 'Interior painting',
        occupation: 'Painter',
      },
    };
    mocks.listSent.mockResolvedValue({
      data: [invitation],
      meta: { totalPages: 1 },
    });
    mocks.getEmployerHirings.mockResolvedValue({ data: [], meta: { totalPages: 1 } });
    mocks.createHiring.mockResolvedValue({
      ...hiringRecord('new-invitation-hiring', 'Pending'),
      invitationId: 'invitation-1',
    });

    renderInRouter(<EmployerInvitationsPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Initiate hiring' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Create offer for Worker');
    expect(screen.getByLabelText('Job / Service Title')).toHaveValue('Interior painting');
    setOfferFields({ title: 'Interior painting', amount: '800', type: 'Fixed' });
    fireEvent.click(screen.getByRole('button', { name: 'Create hiring offer' }));

    await waitFor(() => {
      expect(mocks.createHiring).toHaveBeenCalledWith(token, expect.objectContaining({
        workerId: 'worker-invitation',
        jobId: 'job-invitation',
        invitationId: 'invitation-1',
      }));
    });
    expect(await screen.findByRole('link', { name: 'View hiring agreements' })).toHaveAttribute(
      'href',
      '/employer/hirings',
    );
  });
});
