import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, it } from 'node:test';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import Application from '../src/modules/applications/application.model.js';
import { createSession } from '../src/modules/auth/auth.service.js';
import Session from '../src/modules/auth/session.model.js';
import Hiring from '../src/modules/hirings/hiring.model.js';
import Payment from '../src/modules/payments/payment.model.js';
import NegotiationOffer from '../src/modules/negotiations/negotiation-offer.model.js';
import Invitation from '../src/modules/invitations/invitation.model.js';
import Requirement from '../src/modules/requirements/requirement.model.js';
import User from '../src/modules/users/user.model.js';
import WorkerProfile from '../src/modules/workers/worker.model.js';
import Conversation from '../src/modules/conversations/conversation.model.js';

const dbName = `rs_hirings_test_${randomUUID().slice(0, 8)}`;

describe('hirings API', () => {
  let server;
  let baseUrl;
  let employer;
  let otherEmployer;
  let workers;
  let stranger;

  async function makeUser(name, capabilities) {
    const user = await User.create({
      name,
      email: `${name}@example.com`,
      passwordHash: 'not-used-in-these-tests',
      capabilities,
    });
    const { accessToken } = await createSession(user);
    return { user, token: accessToken };
  }

  async function makeWorker(name) {
    const account = await makeUser(name, ['worker']);
    account.profile = await WorkerProfile.create({
      userId: account.user._id,
      occupation: 'Plumber',
      skills: ['Pipe fitting'],
      experienceYears: 4,
      location: { coordinates: [77.33, 28.57], area: 'Sector 21', city: 'Noida' },
    });
    return account;
  }

  function makeRequirement(owner = employer) {
    return Requirement.create({
      employer: owner.user._id,
      title: 'Kitchen plumbing work',
      description: 'Repair a leaking pipe.',
      occupation: 'Plumber',
      workType: 'on_demand',
      workLocation: { area: 'Sector 21', city: 'Noida' },
      schedule: { startAt: new Date(Date.now() + 86_400_000) },
      vacanciesTotal: 5,
      pricing: { method: 'fixed', amount: 1200 },
    });
  }

  async function call(method, path, { as, body } = {}) {
    const headers = {};
    if (as) headers.authorization = `Bearer ${as.token}`;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const response = await fetch(`${baseUrl}/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }

  async function makeSource(
    worker,
    { kind = 'application', status = 'accepted', owner = employer } = {},
  ) {
    const requirement = await makeRequirement(owner);
    if (kind === 'application') {
      const application = await Application.create({
        requirement: requirement._id,
        worker: worker.profile._id,
        status,
      });
      return {
        requirement,
        application,
        source: { applicationId: String(application._id) },
      };
    }

    const invitation = await Invitation.create({
      requirement: requirement._id,
      employer: owner.user._id,
      workerProfile: worker.profile._id,
      status,
      active: true,
    });
    return {
      requirement,
      invitation,
      source: { invitationId: String(invitation._id) },
    };
  }

  function hiringBody(worker, source, overrides = {}) {
    return {
      title: 'Plumbing service agreement',
      workerId: String(worker.profile._id),
      ...source,
      compensationAmount: 1500,
      compensationType: 'Daily',
      startDate: new Date(Date.now() + 86_400_000).toISOString(),
      workDuration: '3 days',
      workingHours: '9 AM - 5 PM',
      weeklyOff: 'Sunday',
      terms: 'Materials provided by employer.',
      ...overrides,
    };
  }

  async function createHiring(worker, source, { as = employer, overrides } = {}) {
    return call('POST', '/hirings', {
      as,
      body: hiringBody(worker, source, overrides),
    });
  }

  function assertError(result, status, code) {
    assert.equal(result.status, status, JSON.stringify(result.body));
    assert.equal(result.body.success, false);
    assert.equal(typeof result.body.error.message, 'string');
    assert.equal(result.body.error.stack, undefined);
    if (code) assert.equal(result.body.error.code, code);
  }

  before(async () => {
    try {
      await mongoose.connect(env.mongoUri, { dbName, serverSelectionTimeoutMS: 5000 });
    } catch (error) {
      throw new Error(`hiring tests need a running MongoDB: ${error.message}`);
    }
    await Promise.all(
      [Application, Hiring, Payment, NegotiationOffer, Conversation, Invitation, Requirement, WorkerProfile, User, Session]
        .map((model) => model.init()),
    );

    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
    }
    await mongoose.disconnect();
  });

  beforeEach(async () => {
    await Promise.all(
      [Application, Hiring, Payment, NegotiationOffer, Conversation, Invitation, Requirement, WorkerProfile, User, Session]
        .map((model) => model.deleteMany({})),
    );
    employer = await makeUser('hiring-employer', ['employer']);
    otherEmployer = await makeUser('hiring-other-employer', ['employer']);
    stranger = await makeUser('hiring-stranger', ['worker']);
    workers = [];
    for (let index = 0; index < 3; index += 1) {
      workers.push(await makeWorker(`hiring-worker-${index}`));
    }
  });

  it('creates accepted application and invitation hirings with each compensation type', async () => {
    const created = [];
    for (const [index, compensationType] of ['Hourly', 'Daily', 'Monthly', 'Fixed'].entries()) {
      const source = await makeSource(workers[0]);
      const result = await createHiring(workers[0], source.source, {
        overrides: { compensationType },
      });
      assert.equal(result.status, 201, JSON.stringify(result.body));
      assert.equal(result.body.success, true);
      assert.equal(result.body.data.status, 'Pending');
      assert.equal(result.body.data.compensationType, compensationType);
      assert.equal(result.body.data.compensationAmount, 1500);
      assert.equal(result.body.data.workDuration, '3 days');
      assert.equal(result.body.data.terms, 'Materials provided by employer.');
      assert.equal(result.body.data.applicationId._id, source.application._id.toString());
      assert.equal(result.body.data.jobId._id, source.requirement._id.toString());
      created.push(result.body.data);

      if (index === 0) {
        assert.equal(result.body.data.startDate, new Date(
          result.body.data.startDate,
        ).toISOString());
      }
    }

    const invitationSource = await makeSource(workers[1], { kind: 'invitation' });
    const invitationResult = await createHiring(workers[1], invitationSource.source);
    assert.equal(invitationResult.status, 201, JSON.stringify(invitationResult.body));
    assert.equal(
      invitationResult.body.data.invitationId._id,
      invitationSource.invitation._id.toString(),
    );
    assert.equal(created.length, 4);
  });

  it('validates creation fields and requires an accepted source agreement', async () => {
    const accepted = await makeSource(workers[0]);
    for (const overrides of [
      { compensationAmount: 0 },
      { compensationAmount: -1 },
      { compensationType: 'Weekly' },
      { title: undefined },
      { title: '' },
      { startDate: undefined },
    ]) {
      const result = await createHiring(workers[0], accepted.source, { overrides });
      assertError(result, 400, 'VALIDATION_ERROR');
    }

    const pendingApplication = await makeSource(workers[0], {
      status: 'pending',
    });
    // A valid but unaccepted source conflicts with the requested agreement state.
    assertError(
      await createHiring(workers[0], pendingApplication.source),
      409,
      'CONFLICT',
    );

    const pendingInvitation = await makeSource(workers[1], {
      kind: 'invitation',
      status: 'pending',
    });
    assertError(
      await createHiring(workers[1], pendingInvitation.source),
      409,
      'CONFLICT',
    );
  });

  it('prevents duplicate active or pending hirings and unauthorized creation', async () => {
    const applicationSource = await makeSource(workers[0]);
    const first = await createHiring(workers[0], applicationSource.source);
    assert.equal(first.status, 201, JSON.stringify(first.body));
    assertError(
      await createHiring(workers[0], applicationSource.source),
      409,
      'CONFLICT',
    );

    const invitationSource = await makeSource(workers[1], { kind: 'invitation' });
    assert.equal((await createHiring(workers[1], invitationSource.source)).status, 201);
    assertError(
      await createHiring(workers[1], invitationSource.source),
      409,
      'CONFLICT',
    );

    const workerAttempt = await createHiring(
      workers[2],
      applicationSource.source,
      { as: workers[2] },
    );
    assertError(workerAttempt, 403, 'FORBIDDEN');
  });

  it('scopes employer and worker lists and protects hiring details from third parties', async () => {
    const firstSource = await makeSource(workers[0]);
    const first = await createHiring(workers[0], firstSource.source);
    assert.equal(first.status, 201, JSON.stringify(first.body));

    const secondSource = await makeSource(workers[1], { owner: otherEmployer });
    const second = await createHiring(workers[1], secondSource.source, {
      as: otherEmployer,
    });
    assert.equal(second.status, 201, JSON.stringify(second.body));

    const employerList = await call('GET', '/hirings/employer', { as: employer });
    assert.equal(employerList.status, 200);
    assert.deepEqual(employerList.body.data.map((item) => item._id), [first.body.data._id]);

    const workerList = await call('GET', '/hirings/worker', { as: workers[0] });
    assert.equal(workerList.status, 200);
    assert.deepEqual(workerList.body.data.map((item) => item._id), [first.body.data._id]);

    const employerDetail = await call('GET', `/hirings/${first.body.data._id}`, {
      as: employer,
    });
    assert.equal(employerDetail.status, 200);
    const workerDetail = await call('GET', `/hirings/${first.body.data._id}`, {
      as: workers[0],
    });
    assert.equal(workerDetail.status, 200);
    assertError(
      await call('GET', `/hirings/${first.body.data._id}`, { as: stranger }),
      403,
      'FORBIDDEN',
    );
  });

  it('allows only the target worker to respond once while a hiring is pending', async () => {
    const acceptedSource = await makeSource(workers[0]);
    const acceptedHiring = await createHiring(workers[0], acceptedSource.source);
    const acceptedId = acceptedHiring.body.data._id;

    const accepted = await call('PATCH', `/hirings/${acceptedId}/respond`, {
      as: workers[0],
      body: { action: 'accept' },
    });
    assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
    assert.equal(accepted.body.data.status, 'Accepted');

    assertError(
      await call('PATCH', `/hirings/${acceptedId}/respond`, {
        as: workers[0],
        body: { status: 'Rejected' },
      }),
      409,
      'CONFLICT',
    );

    const rejectedSource = await makeSource(workers[1]);
    const rejectedHiring = await createHiring(workers[1], rejectedSource.source);
    assertError(
      await call('PATCH', `/hirings/${rejectedHiring.body.data._id}/respond`, {
        as: workers[0],
        body: { action: 'reject' },
      }),
      403,
      'FORBIDDEN',
    );

    const rejected = await call(
      'PATCH',
      `/hirings/${rejectedHiring.body.data._id}/respond`,
      { as: workers[1], body: { status: 'Rejected' } },
    );
    assert.equal(rejected.status, 200, JSON.stringify(rejected.body));
    assert.equal(rejected.body.data.status, 'Rejected');
  });

  it('preserves negotiation rounds, authorizes replies, and finalizes only the latest offer', async () => {
    const source = await makeSource(workers[0]);
    const created = await createHiring(workers[0], source.source);
    const hiringId = created.body.data._id;
    const initial = await call('GET', `/negotiations/${hiringId}/history`, { as: workers[0] });
    assert.equal(initial.status, 200, JSON.stringify(initial.body));
    assert.equal(initial.body.data.offers.length, 1);
    assert.equal(initial.body.data.offers[0].proposedByRole, 'employer');
    const initialOfferId = initial.body.data.offers[0]._id;

    const counteroffer = {
      compensationAmount: 1800,
      compensationType: 'Daily',
      workingHours: '8 AM - 4 PM',
      weeklyOff: 'Monday',
      jobDuration: '4 days',
      startDate: '2026-03-01',
      additionalTerms: 'Include transportation.',
    };
    assertError(
      await call('POST', `/negotiations/${hiringId}/offers`, {
        as: employer,
        body: counteroffer,
      }),
      409,
      'CONFLICT',
    );
    assertError(
      await call('GET', `/negotiations/${hiringId}/history`, { as: stranger }),
      403,
      'FORBIDDEN',
    );

    const workerCounter = await call('POST', `/negotiations/${hiringId}/offers`, {
      as: workers[0],
      body: counteroffer,
    });
    assert.equal(workerCounter.status, 201, JSON.stringify(workerCounter.body));
    assert.equal(workerCounter.body.data.proposedByRole, 'worker');
    assertError(
      await call('PATCH', `/negotiations/offers/${workerCounter.body.data._id}/respond`, {
        as: workers[0],
        body: { decision: 'Accept' },
      }),
      403,
      'FORBIDDEN',
    );

    const employerCounter = await call('POST', `/negotiations/${hiringId}/offers`, {
      as: employer,
      body: { ...counteroffer, compensationAmount: 1700 },
    });
    assert.equal(employerCounter.status, 201, JSON.stringify(employerCounter.body));
    assertError(
      await call('PATCH', `/negotiations/offers/${workerCounter.body.data._id}/respond`, {
        as: employer,
        body: { decision: 'Accept' },
      }),
      409,
      'CONFLICT',
    );

    const accepted = await call(
      'PATCH',
      `/negotiations/offers/${employerCounter.body.data._id}/respond`,
      { as: workers[0], body: { decision: 'Accept' } },
    );
    assert.equal(accepted.status, 200, JSON.stringify(accepted.body));

    const hiring = await Hiring.findById(hiringId).lean();
    assert.equal(hiring.status, 'Accepted');
    assert.equal(hiring.negotiationStatus, 'Accepted');
    assert.equal(hiring.agreementFinalized, true);
    assert.equal(hiring.finalAgreedAmount, 1700);
    assert.equal(hiring.finalCompensationType, 'Daily');
    assert.equal(hiring.finalWorkingHours, '8 AM - 4 PM');
    assert.equal(hiring.finalWeeklyOff, 'Monday');
    assert.equal(hiring.finalJobDuration, '4 days');
    assert.equal(new Date(hiring.finalStartDate).toISOString().slice(0, 10), '2026-03-01');
    assert.equal(hiring.finalAdditionalTerms, 'Include transportation.');

    const history = await call('GET', `/negotiations/${hiringId}`, { as: employer });
    assert.equal(history.body.data.offers.length, 3);
    assert.equal(history.body.data.offers[0].status, 'Countered');
    assert.equal(history.body.data.offers[1].status, 'Countered');
    assert.equal(history.body.data.offers[2].status, 'Accepted');
    assert.equal(history.body.data.offers[0]._id, initialOfferId);
    assert.equal(history.body.data.agreementFinalized, true);
    assertError(
      await call('PATCH', `/negotiations/offers/${employerCounter.body.data._id}/respond`, {
        as: workers[0],
        body: { decision: 'Reject' },
      }),
      409,
      'CONFLICT',
    );
  });

  it('validates counteroffer terms and lets only the recipient reject', async () => {
    const source = await makeSource(workers[1]);
    const created = await createHiring(workers[1], source.source);
    const hiringId = created.body.data._id;
    const invalid = await call('POST', `/negotiations/${hiringId}/offers`, {
      as: workers[1],
      body: {
        compensationAmount: -5,
        compensationType: 'Weekly',
        workingHours: '',
        weeklyOff: 'Sunday',
        jobDuration: '2 weeks',
        startDate: 'not-a-date',
      },
    });
    assertError(invalid, 400, 'VALIDATION_ERROR');

    const history = await call('GET', `/negotiations/${hiringId}`, { as: workers[1] });
    const offerId = history.body.data.offers[0]._id;
    const rejected = await call('PATCH', `/negotiations/offers/${offerId}/respond`, {
      as: workers[1],
      body: { decision: 'Reject' },
    });
    assert.equal(rejected.status, 200, JSON.stringify(rejected.body));
    const hiring = await Hiring.findById(hiringId).lean();
    assert.equal(hiring.negotiationStatus, 'Rejected');
    assert.equal(hiring.agreementFinalized, false);
  });

  it('enforces employer lifecycle transitions and rejects invalid transitions', async () => {
    const acceptedSource = await makeSource(workers[0]);
    const acceptedHiring = await createHiring(workers[0], acceptedSource.source);
    const hiringId = acceptedHiring.body.data._id;
    await call('PATCH', `/hirings/${hiringId}/respond`, {
      as: workers[0],
      body: { action: 'accept' },
    });

    let result = await call('PATCH', `/hirings/${hiringId}/status`, {
      as: employer,
      body: { status: 'Active' },
    });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(result.body.data.status, 'Active');

    result = await call('PATCH', `/hirings/${hiringId}/status`, {
      as: employer,
      body: { status: 'Completed' },
    });
    assertError(result, 409, 'CONFLICT');

    assertError(
      await call('PATCH', `/hirings/${hiringId}/status`, {
        as: employer,
        body: { status: 'Pending' },
      }),
      403,
      'FORBIDDEN',
    );

    const rejectedSource = await makeSource(workers[1]);
    const rejectedHiring = await createHiring(workers[1], rejectedSource.source);
    await call('PATCH', `/hirings/${rejectedHiring.body.data._id}/respond`, {
      as: workers[1],
      body: { action: 'reject' },
    });
    assertError(
      await call('PATCH', `/hirings/${rejectedHiring.body.data._id}/status`, {
        as: employer,
        body: { status: 'Active' },
      }),
      400,
      'VALIDATION_ERROR',
    );

    const cancelledSource = await makeSource(workers[2]);
    const cancelledHiring = await createHiring(workers[2], cancelledSource.source);
    await call('PATCH', `/hirings/${cancelledHiring.body.data._id}/respond`, {
      as: workers[2],
      body: { action: 'accept' },
    });
    const cancelled = await call(
      'PATCH',
      `/hirings/${cancelledHiring.body.data._id}/status`,
      { as: employer, body: { status: 'Cancelled' } },
    );
    assert.equal(cancelled.status, 200, JSON.stringify(cancelled.body));
    assert.equal(cancelled.body.data.status, 'Cancelled');
  });

  it('requires a paid advance and both parties for early service completion confirmation', async () => {
    const source = await makeSource(workers[0]);
    const created = await createHiring(workers[0], source.source, {
      overrides: { startDate: new Date(Date.now() + 2 * 86_400_000).toISOString() },
    });
    const hiringId = created.body.data._id;
    await call('PATCH', `/hirings/${hiringId}/respond`, {
      as: workers[0],
      body: { action: 'accept' },
    });
    await call('PATCH', `/hirings/${hiringId}/status`, {
      as: employer,
      body: { status: 'Active' },
    });

    assertError(
      await call('PATCH', `/hirings/${hiringId}/complete`, { as: workers[0], body: {} }),
      409,
      'CONFLICT',
    );
    await Payment.create({
      hiringId,
      employerId: employer.user._id,
      workerId: workers[0].profile._id,
      amount: 30_000,
      currency: 'INR',
      paymentType: 'ADVANCE',
      status: 'SUCCESS',
      advancePercentage: 20,
    });
    assertError(
      await call('PATCH', `/hirings/${hiringId}/complete`, { as: workers[1], body: {} }),
      403,
      'FORBIDDEN',
    );

    const completed = await call('PATCH', `/hirings/${hiringId}/complete`, {
      as: workers[0],
      body: {},
    });
    assert.equal(completed.status, 200, JSON.stringify(completed.body));
    assert.equal(completed.body.data.status, 'Active');
    assert.equal(completed.body.data.serviceStatus, 'AWAITING_EMPLOYER_CONFIRMATION');
    assert.ok(completed.body.data.completedAt);
    assertError(
      await call('PATCH', `/hirings/${hiringId}/complete`, { as: workers[0], body: {} }),
      409,
      'CONFLICT',
    );

    assertError(
      await call('PATCH', `/hirings/${hiringId}/confirm-completion`, {
        as: workers[0],
        body: {},
      }),
      403,
      'FORBIDDEN',
    );
    assertError(
      await call('PATCH', `/hirings/${hiringId}/confirm-completion`, {
        as: otherEmployer,
        body: {},
      }),
      403,
      'FORBIDDEN',
    );

    const confirmed = await call('PATCH', `/hirings/${hiringId}/confirm-completion`, {
      as: employer,
      body: {},
    });
    assert.equal(confirmed.status, 200, JSON.stringify(confirmed.body));
    assert.equal(confirmed.body.data.status, 'Completed');
    assert.equal(confirmed.body.data.serviceStatus, 'EMPLOYER_CONFIRMED');
    assert.ok(confirmed.body.data.employerConfirmedAt);
    assertError(
      await call('PATCH', `/hirings/${hiringId}/confirm-completion`, {
        as: employer,
        body: {},
      }),
      409,
      'CONFLICT',
    );
  });

  it('allows late completion and blocks final confirmation after a reported problem', async () => {
    const source = await makeSource(workers[0]);
    const created = await createHiring(workers[0], source.source, {
      overrides: { startDate: new Date(Date.now() - 2 * 86_400_000).toISOString() },
    });
    const hiringId = created.body.data._id;
    await call('PATCH', `/hirings/${hiringId}/respond`, {
      as: workers[0],
      body: { action: 'accept' },
    });
    await call('PATCH', `/hirings/${hiringId}/status`, {
      as: employer,
      body: { status: 'Active' },
    });
    await Payment.create({
      hiringId,
      employerId: employer.user._id,
      workerId: workers[0].profile._id,
      amount: 30_000,
      currency: 'INR',
      paymentType: 'ADVANCE',
      status: 'SUCCESS',
      advancePercentage: 20,
    });

    const completed = await call('PATCH', `/hirings/${hiringId}/complete`, {
      as: workers[0],
      body: {},
    });
    assert.equal(completed.status, 200, JSON.stringify(completed.body));
    const disputed = await call('POST', `/hirings/${hiringId}/dispute`, {
      as: employer,
      body: { description: 'The repair is incomplete.' },
    });
    assert.equal(disputed.status, 200, JSON.stringify(disputed.body));
    assert.equal(disputed.body.data.serviceStatus, 'DISPUTED');
    assert.equal(disputed.body.data.disputeDescription, 'The repair is incomplete.');
    assertError(
      await call('PATCH', `/hirings/${hiringId}/confirm-completion`, {
        as: employer,
        body: {},
      }),
      409,
      'CONFLICT',
    );
    assertError(
      await call('POST', `/hirings/${hiringId}/dispute`, {
        as: employer,
        body: { description: '' },
      }),
      400,
      'VALIDATION_ERROR',
    );
  });
});
