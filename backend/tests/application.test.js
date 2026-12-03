import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, it } from 'node:test';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import Application from '../src/modules/applications/application.model.js';
import { createSession } from '../src/modules/auth/auth.service.js';
import Session from '../src/modules/auth/session.model.js';
import Requirement from '../src/modules/requirements/requirement.model.js';
import User from '../src/modules/users/user.model.js';
import WorkerProfile from '../src/modules/workers/worker.model.js';
import Conversation from '../src/modules/conversations/conversation.model.js';

// Unlike the stubbed suites, these need a running MongoDB: the unique index and
// the conditional vacancy update cannot be exercised with in-memory stubs.
// Everything happens in a throwaway database that is dropped afterwards.
const dbName = `rs_applications_test_${randomUUID().slice(0, 8)}`;

describe('job applications API', () => {
  let server;
  let baseUrl;
  let employer;
  let otherEmployer;
  let workers;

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

  async function makeWorker(name, capabilities = ['worker']) {
    const account = await makeUser(name, capabilities);
    account.profile = await WorkerProfile.create({
      userId: account.user._id,
      occupation: 'Plumber',
      skills: ['Pipe fitting'],
      location: { coordinates: [77.33, 28.57], area: 'Sector 21', city: 'Noida' },
    });
    return account;
  }

  function makeRequirement(overrides = {}) {
    return Requirement.create({
      employer: employer.user._id,
      title: 'Fix a kitchen sink',
      description: 'Leaking pipe.',
      occupation: 'Plumber',
      workType: 'on_demand',
      workLocation: { area: 'Sector 21', city: 'Noida', address: 'House 12' },
      schedule: { startAt: new Date(Date.now() + 86_400_000) },
      vacanciesTotal: 2,
      pricing: { method: 'fixed', amount: 800 },
      ...overrides,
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

  const apply = (as, requirement, body = {}) =>
    call('POST', `/requirements/${requirement._id}/applications`, { as, body });

  async function applyOk(as, requirement, body) {
    const result = await apply(as, requirement, body);
    assert.equal(result.status, 201, JSON.stringify(result.body));
    return result.body.data;
  }

  const review = (as, application, status) =>
    call('PATCH', `/applications/${application._id}/status`, { as, body: { status } });

  const withdraw = (as, application) =>
    call('POST', `/applications/${application._id}/withdraw`, { as });

  const filled = async (requirement) =>
    (await Requirement.findById(requirement._id)).vacanciesFilled;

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
      throw new Error(`application tests need a running MongoDB: ${error.message}`);
    }
    await Promise.all(
      [Application, Conversation, Requirement, WorkerProfile, User, Session]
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
      [Application, Conversation, Requirement, WorkerProfile, User, Session]
        .map((model) => model.deleteMany({})),
    );
    employer = await makeUser('employer-a', ['employer']);
    otherEmployer = await makeUser('employer-b', ['employer']);
    workers = [];
    for (let index = 0; index < 5; index += 1) {
      workers.push(await makeWorker(`worker-${index}`));
    }
  });

  describe('authentication and authorization', () => {
    it('returns 401 without a token on every route', async () => {
      const id = new mongoose.Types.ObjectId();
      for (const [method, path] of [
        ['POST', `/requirements/${id}/applications`],
        ['GET', `/requirements/${id}/applications`],
        ['GET', '/applications/me'],
        ['POST', `/applications/${id}/withdraw`],
        ['PATCH', `/applications/${id}/status`],
      ]) {
        assertError(await call(method, path), 401);
      }
    });

    it('returns 403 on worker routes without a worker profile, before validation', async () => {
      const noProfile = await makeUser('no-profile', ['worker']);
      const requirement = await makeRequirement();
      assertError(await apply(noProfile, requirement, { nope: 1 }), 403, 'FORBIDDEN');
      assertError(await call('GET', '/applications/me', { as: noProfile }), 403, 'FORBIDDEN');
      assertError(await withdraw(noProfile, { _id: 'bad-id' }), 403, 'FORBIDDEN');
      assert.equal(await Application.countDocuments(), 0);
    });

    it('returns 403 on employer routes without the employer capability', async () => {
      const requirement = await makeRequirement();
      const application = await applyOk(workers[0], requirement);
      assertError(
        await call('GET', `/requirements/${requirement._id}/applications`, { as: workers[0] }),
        403,
        'FORBIDDEN',
      );
      assertError(await review(workers[0], application, 'accepted'), 403, 'FORBIDDEN');
    });

    it('leaves the existing requirement routes working', async () => {
      const requirement = await makeRequirement();
      const result = await call('GET', `/requirements/${requirement._id}`, { as: workers[0] });
      assert.equal(result.status, 200);
    });
  });

  describe('POST /api/requirements/:id/applications', () => {
    it('creates a pending application', async () => {
      const requirement = await makeRequirement();
      const data = await applyOk(workers[0], requirement, { message: '  I can help  ' });
      assert.equal(data.status, 'pending');
      assert.equal(data.message, 'I can help');
      assert.equal(data.requirement, String(requirement._id));
      assert.equal(data.worker, String(workers[0].profile._id));
      assert.equal(data.offer, undefined);
      assert.equal(data.__v, undefined);
      assert.equal(await filled(requirement), 0);
    });

    it('accepts a request with no body', async () => {
      const requirement = await makeRequirement();
      const result = await call('POST', `/requirements/${requirement._id}/applications`, {
        as: workers[0],
      });
      assert.equal(result.status, 201);
    });

    it('returns 409 for a duplicate, including after withdrawal', async () => {
      const requirement = await makeRequirement();
      const application = await applyOk(workers[0], requirement);
      assertError(await apply(workers[0], requirement), 409, 'CONFLICT');
      assert.equal((await withdraw(workers[0], application)).status, 200);
      assertError(await apply(workers[0], requirement), 409, 'CONFLICT');
      assert.equal(await Application.countDocuments(), 1);
    });

    it('lets only one of several parallel duplicates through', async () => {
      const requirement = await makeRequirement();
      const results = await Promise.all(
        Array.from({ length: 6 }, () => apply(workers[0], requirement)),
      );
      assert.deepEqual(results.map((r) => r.status).sort(), [201, 409, 409, 409, 409, 409]);
      assert.equal(await Application.countDocuments(), 1);
    });

    it('returns 409 for a closed or full requirement', async () => {
      const closed = await makeRequirement({ status: 'closed' });
      const full = await makeRequirement({ vacanciesTotal: 1, vacanciesFilled: 1 });
      let result = await apply(workers[0], closed);
      assertError(result, 409, 'CONFLICT');
      assert.match(result.body.error.message, /closed/i);
      result = await apply(workers[0], full);
      assertError(result, 409, 'CONFLICT');
      assert.match(result.body.error.message, /filled/i);
    });

    it('blocks an employer from applying to their own requirement', async () => {
      const dual = await makeWorker('dual-role', ['worker', 'employer']);
      const requirement = await makeRequirement({ employer: dual.user._id });
      assertError(await apply(dual, requirement), 403, 'FORBIDDEN');
      assert.equal(await Application.countDocuments(), 0);
    });

    it('returns 404 for a missing requirement and 400 for a malformed id', async () => {
      assertError(await apply(workers[0], { _id: new mongoose.Types.ObjectId() }), 404, 'NOT_FOUND');
      assertError(await apply(workers[0], { _id: 'nope' }), 400, 'VALIDATION_ERROR');
    });

    it('rejects bad bodies and unknown fields', async () => {
      const requirement = await makeRequirement({ pricing: { method: 'negotiable' } });
      for (const body of [
        { status: 'accepted' },
        { worker: String(workers[1].profile._id) },
        { message: 5 },
        { message: 'x'.repeat(1001) },
        { offer: null },
        { offer: 500 },
        { offer: {} },
        { offer: { amount: 0 } },
        { offer: { amount: '500' } },
        { offer: { amount: 500, currency: 'RUPEES' } },
        { offer: { amount: 500, unit: 'per_year' } },
        { offer: { amount: 500, method: 'fixed' } },
        [],
      ]) {
        assertError(await apply(workers[0], requirement, body), 400, 'VALIDATION_ERROR');
      }
      assert.equal(await Application.countDocuments(), 0);
    });

    it('requires an offer for open_to_offers', async () => {
      const requirement = await makeRequirement({
        pricing: { method: 'open_to_offers', unit: 'per_day', currency: 'USD' },
      });
      const result = await apply(workers[0], requirement);
      assertError(result, 400, 'VALIDATION_ERROR');
      assert.equal(result.body.error.details[0].field, 'offer');

      const data = await applyOk(workers[0], requirement, { offer: { amount: 900 } });
      assert.deepEqual(data.offer, { amount: 900, currency: 'USD', unit: 'per_day' });
    });

    it('treats the offer as optional for negotiable and rejects it for fixed', async () => {
      const negotiable = await makeRequirement({ pricing: { method: 'negotiable' } });
      assert.equal((await applyOk(workers[0], negotiable)).offer, undefined);
      const data = await applyOk(workers[1], negotiable, {
        offer: { amount: 700, currency: 'inr', unit: 'per_hour' },
      });
      assert.deepEqual(data.offer, { amount: 700, currency: 'INR', unit: 'per_hour' });

      const fixed = await makeRequirement();
      assertError(await apply(workers[0], fixed, { offer: { amount: 700 } }), 400, 'VALIDATION_ERROR');
    });
  });

  describe('GET /api/applications/me', () => {
    it('returns only the caller’s applications, newest first, paginated and filtered', async () => {
      const created = [];
      for (let index = 0; index < 3; index += 1) {
        created.push(await applyOk(workers[0], await makeRequirement()));
      }
      await applyOk(workers[1], await makeRequirement());
      await withdraw(workers[0], created[0]);

      let result = await call('GET', '/applications/me?limit=2', { as: workers[0] });
      assert.equal(result.status, 200);
      assert.deepEqual(result.body.data.map((a) => a._id), [created[2]._id, created[1]._id]);
      assert.deepEqual(result.body.meta, { page: 1, limit: 2, total: 3, totalPages: 2 });

      result = await call('GET', '/applications/me?page=2&limit=2', { as: workers[0] });
      assert.deepEqual(result.body.data.map((a) => a._id), [created[0]._id]);

      result = await call('GET', '/applications/me?status=withdrawn', { as: workers[0] });
      assert.deepEqual(result.body.data.map((a) => a._id), [created[0]._id]);
      assert.equal(result.body.meta.total, 1);

      result = await call('GET', '/applications/me?limit=500', { as: workers[0] });
      assert.equal(result.body.meta.limit, 50);
    });

    it('exposes only a safe requirement summary and hides the reviewer', async () => {
      const application = await applyOk(workers[0], await makeRequirement());
      await review(employer, application, 'rejected');

      const [item] = (await call('GET', '/applications/me', { as: workers[0] })).body.data;
      assert.deepEqual(
        Object.keys(item.requirement).sort(),
        ['_id', 'pricing', 'schedule', 'status', 'title'],
      );
      assert.equal(item.reviewedBy, undefined);
      assert.ok(item.reviewedAt);
    });

    it('rejects invalid pagination, filters and unknown parameters', async () => {
      for (const query of [
        'page=0',
        'limit=0',
        'limit=abc',
        'page=-1',
        'page=99999999999999999999',
        'page=1&page=2',
        'status=archived',
        'status=pending&status=accepted',
        'worker=abc',
      ]) {
        assertError(
          await call('GET', `/applications/me?${query}`, { as: workers[0] }),
          400,
          'VALIDATION_ERROR',
        );
      }
    });
  });

  describe('POST /api/applications/:id/withdraw', () => {
    it('withdraws a pending application once', async () => {
      const requirement = await makeRequirement();
      const application = await applyOk(workers[0], requirement);
      const result = await withdraw(workers[0], application);
      assert.equal(result.status, 200);
      assert.equal(result.body.data.status, 'withdrawn');
      assert.ok(result.body.data.withdrawnAt);
      assertError(await withdraw(workers[0], application), 409, 'CONFLICT');
      assertError(await review(employer, application, 'accepted'), 409, 'CONFLICT');
      assert.equal(await filled(requirement), 0);
    });

    it('returns 409 for accepted and rejected applications', async () => {
      const requirement = await makeRequirement();
      const accepted = await applyOk(workers[0], requirement);
      const rejected = await applyOk(workers[1], requirement);
      await review(employer, accepted, 'accepted');
      await review(employer, rejected, 'rejected');
      assertError(await withdraw(workers[0], accepted), 409, 'CONFLICT');
      assertError(await withdraw(workers[1], rejected), 409, 'CONFLICT');
      assert.equal(await filled(requirement), 1);
    });

    it('returns 403 for another worker, 404 and 400 for bad targets, and rejects a body', async () => {
      const application = await applyOk(workers[0], await makeRequirement());
      assertError(await withdraw(workers[1], application), 403, 'FORBIDDEN');
      assertError(
        await withdraw(workers[0], { _id: new mongoose.Types.ObjectId() }),
        404,
        'NOT_FOUND',
      );
      assertError(await withdraw(workers[0], { _id: 'nope' }), 400, 'VALIDATION_ERROR');
      assertError(
        await call('POST', `/applications/${application._id}/withdraw`, {
          as: workers[0],
          body: { reason: 'x' },
        }),
        400,
        'VALIDATION_ERROR',
      );
      assert.equal((await Application.findById(application._id)).status, 'pending');
    });
  });

  describe('GET /api/requirements/:id/applications', () => {
    it('lists applications for the owner with pagination and a status filter', async () => {
      const requirement = await makeRequirement();
      const first = await applyOk(workers[0], requirement);
      const second = await applyOk(workers[1], requirement);
      const third = await applyOk(workers[2], requirement);
      await applyOk(workers[3], await makeRequirement());
      await review(employer, first, 'rejected');
      const path = `/requirements/${requirement._id}/applications`;

      let result = await call('GET', `${path}?limit=2`, { as: employer });
      assert.equal(result.status, 200);
      assert.deepEqual(result.body.data.map((a) => a._id), [third._id, second._id]);
      assert.deepEqual(result.body.meta, { page: 1, limit: 2, total: 3, totalPages: 2 });

      result = await call('GET', `${path}?status=rejected`, { as: employer });
      assert.deepEqual(result.body.data.map((a) => a._id), [first._id]);
      assertError(await call('GET', `${path}?status=nope`, { as: employer }), 400);
    });

    it('exposes only a safe worker summary', async () => {
      const requirement = await makeRequirement();
      await applyOk(workers[0], requirement);
      const result = await call('GET', `/requirements/${requirement._id}/applications`, {
        as: employer,
      });
      const { worker } = result.body.data[0];
      assert.equal(worker.occupation, 'Plumber');
      assert.equal(worker.name, workers[0].user.name);
      assert.deepEqual(worker.location, { area: 'Sector 21', city: 'Noida' });
      for (const field of ['userId', 'email', 'profileStatus', 'preferredRadiusKm']) {
        assert.equal(worker[field], undefined, field);
      }
      assert.doesNotMatch(JSON.stringify(result.body), /coordinates|passwordHash|@example\.com/);
    });

    it('returns 403 to a non-owner, 404 when missing and 400 for a malformed id', async () => {
      const requirement = await makeRequirement();
      assertError(
        await call('GET', `/requirements/${requirement._id}/applications`, { as: otherEmployer }),
        403,
        'FORBIDDEN',
      );
      assertError(
        await call('GET', `/requirements/${new mongoose.Types.ObjectId()}/applications`, {
          as: employer,
        }),
        404,
        'NOT_FOUND',
      );
      assertError(
        await call('GET', '/requirements/nope/applications', { as: employer }),
        400,
        'VALIDATION_ERROR',
      );
    });
  });

  describe('PATCH /api/applications/:id/status', () => {
    it('accepts and claims one vacancy without changing the requirement status', async () => {
      const requirement = await makeRequirement({ vacanciesTotal: 1 });
      const application = await applyOk(workers[0], requirement);
      const result = await review(employer, application, 'accepted');
      assert.equal(result.status, 200);
      assert.equal(result.body.data.status, 'accepted');
      assert.equal(result.body.data.reviewedBy, String(employer.user._id));
      assert.ok(result.body.data.reviewedAt);
      const stored = await Requirement.findById(requirement._id);
      assert.equal(stored.vacanciesFilled, 1);
      assert.equal(stored.status, 'open');
    });

    it('rejects without touching vacancies, even when closed', async () => {
      const requirement = await makeRequirement();
      const application = await applyOk(workers[0], requirement);
      await Requirement.updateOne({ _id: requirement._id }, { status: 'closed' });
      const result = await review(employer, application, 'rejected');
      assert.equal(result.status, 200);
      assert.equal(result.body.data.status, 'rejected');
      assert.equal(await filled(requirement), 0);
    });

    it('returns 409 for every transition out of a terminal status', async () => {
      const requirement = await makeRequirement({ vacanciesTotal: 5 });
      const accepted = await applyOk(workers[0], requirement);
      const rejected = await applyOk(workers[1], requirement);
      const withdrawn = await applyOk(workers[2], requirement);
      await review(employer, accepted, 'accepted');
      await review(employer, rejected, 'rejected');
      await withdraw(workers[2], withdrawn);

      for (const application of [accepted, rejected, withdrawn]) {
        for (const status of ['accepted', 'rejected']) {
          assertError(await review(employer, application, status), 409, 'CONFLICT');
        }
      }
      assert.equal(await filled(requirement), 1);
    });

    it('returns 403 to a non-owner and changes nothing', async () => {
      const requirement = await makeRequirement();
      const application = await applyOk(workers[0], requirement);
      assertError(await review(otherEmployer, application, 'accepted'), 403, 'FORBIDDEN');
      assert.equal((await Application.findById(application._id)).status, 'pending');
      assert.equal(await filled(requirement), 0);
    });

    it('validates the id and body and returns 404 for missing records', async () => {
      const requirement = await makeRequirement();
      const application = await applyOk(workers[0], requirement);
      for (const status of ['pending', 'withdrawn', 'nope', undefined]) {
        assertError(await review(employer, application, status), 400, 'VALIDATION_ERROR');
      }
      assertError(
        await call('PATCH', `/applications/${application._id}/status`, {
          as: employer,
          body: { status: 'accepted', reviewedBy: String(otherEmployer.user._id) },
        }),
        400,
        'VALIDATION_ERROR',
      );
      assertError(await review(employer, { _id: 'nope' }, 'accepted'), 400, 'VALIDATION_ERROR');
      assertError(
        await review(employer, { _id: new mongoose.Types.ObjectId() }, 'accepted'),
        404,
        'NOT_FOUND',
      );
      await Requirement.deleteOne({ _id: requirement._id });
      assertError(await review(employer, application, 'accepted'), 404, 'NOT_FOUND');
    });

    it('returns 409 when accepting on a closed requirement and stays pending', async () => {
      const requirement = await makeRequirement();
      const application = await applyOk(workers[0], requirement);
      await Requirement.updateOne({ _id: requirement._id }, { status: 'closed' });
      const result = await review(employer, application, 'accepted');
      assertError(result, 409, 'CONFLICT');
      assert.match(result.body.error.message, /closed/i);
      const stored = await Application.findById(application._id);
      assert.equal(stored.status, 'pending');
      assert.equal(stored.reviewedAt, undefined);
      assert.equal(stored.reviewedBy, undefined);
      assert.equal(await filled(requirement), 0);
    });

    it('never exceeds two vacancies', async () => {
      const requirement = await makeRequirement({ vacanciesTotal: 2 });
      const applications = [];
      for (const worker of workers.slice(0, 3)) {
        applications.push(await applyOk(worker, requirement));
      }
      assert.equal((await review(employer, applications[0], 'accepted')).status, 200);
      assert.equal((await review(employer, applications[1], 'accepted')).status, 200);
      const result = await review(employer, applications[2], 'accepted');
      assertError(result, 409, 'CONFLICT');
      assert.match(result.body.error.message, /filled/i);
      assert.equal(await filled(requirement), 2);
      assert.equal((await Application.findById(applications[2]._id)).status, 'pending');
    });

    it('reverts to pending when the vacancy update itself fails', async (t) => {
      const requirement = await makeRequirement();
      const application = await applyOk(workers[0], requirement);
      t.mock.method(console, 'error', () => {});
      t.mock.method(Requirement, 'findOneAndUpdate', async () => {
        throw new Error('database unavailable');
      });
      assertError(await review(employer, application, 'accepted'), 500);
      const stored = await Application.findById(application._id);
      assert.equal(stored.status, 'pending');
      assert.equal(stored.reviewedBy, undefined);
    });
  });

  describe('concurrency', () => {
    // Repeated so that an unlucky ordering is more likely to show up.
    const ROUNDS = 5;

    it('lets exactly one of several parallel accepts take a single vacancy', async () => {
      for (let round = 0; round < ROUNDS; round += 1) {
        const requirement = await makeRequirement({ vacanciesTotal: 1 });
        const applications = [];
        for (const worker of workers) {
          applications.push(await applyOk(worker, requirement));
        }

        const results = await Promise.all(
          applications.map((application) => review(employer, application, 'accepted')),
        );

        assert.deepEqual(results.map((r) => r.status).sort(), [200, 409, 409, 409, 409]);
        assert.equal(await filled(requirement), 1);
        const count = (status) =>
          Application.countDocuments({ requirement: requirement._id, status });
        assert.equal(await count('accepted'), 1);
        assert.equal(await count('pending'), 4);
      }
    });

    it('claims one vacancy when the same application is accepted in parallel', async () => {
      const requirement = await makeRequirement({ vacanciesTotal: 5 });
      const application = await applyOk(workers[0], requirement);
      const results = await Promise.all(
        Array.from({ length: 5 }, () => review(employer, application, 'accepted')),
      );
      assert.deepEqual(results.map((r) => r.status).sort(), [200, 409, 409, 409, 409]);
      assert.equal(await filled(requirement), 1);
    });

    it('keeps vacancies consistent when accept and withdraw race', async () => {
      for (let round = 0; round < ROUNDS; round += 1) {
        const requirement = await makeRequirement();
        const application = await applyOk(workers[0], requirement);
        const results = await Promise.all([
          review(employer, application, 'accepted'),
          withdraw(workers[0], application),
        ]);
        assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
        const { status } = await Application.findById(application._id);
        assert.equal(await filled(requirement), status === 'accepted' ? 1 : 0);
      }
    });
  });
});
