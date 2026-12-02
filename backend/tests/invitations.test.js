import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { createSession } from '../src/modules/auth/auth.service.js';
import Session from '../src/modules/auth/session.model.js';
import Invitation from '../src/modules/invitations/invitation.model.js';
import Requirement from '../src/modules/requirements/requirement.model.js';
import User from '../src/modules/users/user.model.js';
import WorkerProfile from '../src/modules/workers/worker.model.js';

function getPath(doc, path) {
  return path.split('.').reduce((value, key) => value?.[key], doc.toObject());
}

function matches(doc, filter) {
  return Object.entries(filter).every(([path, expected]) => {
    if (path === '$or') return expected.some((condition) => matches(doc, condition));
    const actual = getPath(doc, path);
    if (
      expected &&
      typeof expected === 'object' &&
      !(expected instanceof Date) &&
      Object.keys(expected).some((key) => key.startsWith('$'))
    ) {
      if ('$exists' in expected && (actual !== undefined) !== expected.$exists) return false;
      if ('$gt' in expected && !(actual > expected.$gt)) return false;
      if ('$lt' in expected && !(actual < expected.$lt)) return false;
      if ('$lte' in expected && !(actual <= expected.$lte)) return false;
      return true;
    }
    return String(actual) === String(expected);
  });
}

function createModelStore(Model, methods) {
  const docs = new Map();
  const originals = Object.fromEntries(methods.map((name) => [name, Model[name]]));
  let clock = Date.now();

  const findMatch = (filter) => [...docs.values()].find((doc) => matches(doc, filter));
  const applyUpdate = (doc, update) => {
    if (update.$set) doc.set(update.$set);
    for (const [path, amount] of Object.entries(update.$inc ?? {})) {
      doc.set(path, (doc.get(path) ?? 0) + amount);
    }
  };

  return {
    docs,
    install() {
      if (methods.includes('create')) {
        Model.create = async (data) => {
          if (Model === Invitation && data.active) {
            const duplicate = [...docs.values()].some(
              (doc) =>
                doc.active &&
                String(doc.requirement) === String(data.requirement) &&
                String(doc.workerProfile) === String(data.workerProfile),
            );
            if (duplicate) {
              throw Object.assign(new Error('Duplicate active invitation'), {
                code: 11000,
              });
            }
          }
          const doc = new Model(data);
          await doc.validate();
          clock += 1000;
          doc.createdAt = new Date(clock);
          doc.updatedAt = doc.createdAt;
          docs.set(String(doc._id), doc);
          return doc;
        };
      }
      if (methods.includes('findById')) {
        Model.findById = async (id) => docs.get(String(id)) ?? null;
      }
      if (methods.includes('findOne')) {
        Model.findOne = async (filter) => findMatch(filter) ?? null;
      }
      if (methods.includes('countDocuments')) {
        Model.countDocuments = async (filter) =>
          [...docs.values()].filter((doc) => matches(doc, filter)).length;
      }
      if (methods.includes('find')) {
        Model.find = (filter) => {
          let skip = 0;
          let limit = Infinity;
          const query = {
            populate: () => query,
            sort: () => query,
            skip: (value) => {
              skip = value;
              return query;
            },
            limit: (value) => {
              limit = value;
              return query;
            },
            then: (resolve, reject) =>
              Promise.resolve(
                [...docs.values()]
                  .filter((doc) => matches(doc, filter))
                  .sort((a, b) => b.createdAt - a.createdAt)
                  .slice(skip, skip + limit),
              ).then(resolve, reject),
          };
          return query;
        };
      }
      if (methods.includes('findOneAndUpdate')) {
        Model.findOneAndUpdate = async (filter, update) => {
          const doc = findMatch(filter);
          if (!doc) return null;
          applyUpdate(doc, update);
          return doc;
        };
      }
      if (methods.includes('updateOne')) {
        Model.updateOne = async (filter, update) => {
          const doc = findMatch(filter);
          if (!doc) return { matchedCount: 0 };
          applyUpdate(doc, update);
          return { matchedCount: 1 };
        };
      }
    },
    restore() {
      for (const [name, original] of Object.entries(originals)) Model[name] = original;
    },
  };
}

function futureIso(hoursFromNow) {
  return new Date(Date.now() + hoursFromNow * 3_600_000).toISOString();
}

function validRequirement(vacanciesTotal = 2) {
  return {
    title: 'Need a plumber for kitchen sink',
    description: 'Leaking pipe under the sink.',
    occupation: 'Plumber',
    workType: 'on_demand',
    workLocation: { area: 'Sector 21', city: 'Noida' },
    schedule: { startAt: futureIso(24) },
    vacanciesTotal,
    pricing: { method: 'fixed', amount: 800, unit: 'per_job' },
  };
}

describe('worker invitations API', () => {
  const requirements = createModelStore(Requirement, [
    'create',
    'findById',
    'findOneAndUpdate',
    'updateOne',
  ]);
  const invitations = createModelStore(Invitation, [
    'create',
    'find',
    'findOne',
    'findOneAndUpdate',
    'countDocuments',
  ]);
  const workers = createModelStore(WorkerProfile, ['findById', 'findOne']);
  const users = new Map();
  const sessions = new Map();
  const originals = {
    userFindById: User.findById,
    sessionCreate: Session.create,
    sessionFindOne: Session.findOne,
  };
  const tokens = {};
  let server;
  let baseUrl;

  const makeUser = (name, capabilities) => {
    const user = {
      _id: new mongoose.Types.ObjectId(),
      name,
      email: `${name}@example.com`,
      capabilities,
    };
    users.set(String(user._id), user);
    return user;
  };

  const employer = makeUser('invitation-employer', ['employer']);
  const otherEmployer = makeUser('other-employer', ['employer']);
  const worker = makeUser('invitation-worker', ['worker']);
  const otherWorker = makeUser('other-worker', ['worker']);
  const workerProfile = new WorkerProfile({
    _id: new mongoose.Types.ObjectId(),
    userId: worker._id,
    occupation: 'Plumber',
    skills: ['Repairs'],
    location: { coordinates: [77.2, 28.6] },
  });
  const otherWorkerProfile = new WorkerProfile({
    _id: new mongoose.Types.ObjectId(),
    userId: otherWorker._id,
    occupation: 'Plumber',
    skills: ['Repairs'],
    location: { coordinates: [77.2, 28.6] },
  });
  workers.docs.set(String(workerProfile._id), workerProfile);
  workers.docs.set(String(otherWorkerProfile._id), otherWorkerProfile);

  async function call(method, path, { as, body } = {}) {
    const headers = {};
    if (as) headers.authorization = `Bearer ${tokens[as]}`;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }

  async function createRequirement(vacanciesTotal = 2) {
    const response = await call('POST', '/api/requirements', {
      as: 'employer',
      body: validRequirement(vacanciesTotal),
    });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    return response.body.data;
  }

  async function sendInvitationAs(as, requirementId, profileId = workerProfile._id) {
    return call('POST', `/api/requirements/${requirementId}/invitations`, {
      as,
      body: { workerProfileId: String(profileId), message: 'Please join our team.' },
    });
  }

  const sendInvitation = (requirementId, profileId = workerProfile._id) =>
    sendInvitationAs('employer', requirementId, profileId);

  before(async () => {
    requirements.install();
    invitations.install();
    workers.install();
    User.findById = async (id) => users.get(String(id)) ?? null;
    Session.create = async (data) => {
      const session = { ...data, _id: new mongoose.Types.ObjectId(), revokedAt: null };
      sessions.set(String(session._id), session);
      return session;
    };
    Session.findOne = async (filter) => sessions.get(String(filter._id)) ?? null;
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    tokens.employer = (await createSession(employer)).accessToken;
    tokens.otherEmployer = (await createSession(otherEmployer)).accessToken;
    tokens.worker = (await createSession(worker)).accessToken;
    tokens.otherWorker = (await createSession(otherWorker)).accessToken;
  });

  after(async () => {
    requirements.restore();
    invitations.restore();
    workers.restore();
    User.findById = originals.userFindById;
    Session.create = originals.sessionCreate;
    Session.findOne = originals.sessionFindOne;
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  });

  beforeEach(() => {
    requirements.docs.clear();
    invitations.docs.clear();
  });

  it('creates invitations only for owned, open requirements and prevents duplicates', async () => {
    const requirement = await createRequirement();
    const sent = await sendInvitation(requirement._id);
    assert.equal(sent.status, 201);
    assert.equal(sent.body.data.message, 'Please join our team.');

    const duplicate = await sendInvitation(requirement._id);
    assert.equal(duplicate.status, 409);

    const wrongOwner = await call(
      'POST',
      `/api/requirements/${requirement._id}/invitations`,
      {
        as: 'otherEmployer',
        body: { workerProfileId: String(otherWorkerProfile._id) },
      },
    );
    assert.equal(wrongOwner.status, 403);

    requirements.docs.get(String(requirement._id)).status = 'closed';
    const closed = await sendInvitation(requirement._id, otherWorkerProfile._id);
    assert.equal(closed.status, 409);
  });

  it('limits received invitations to the worker and processes decisions once', async () => {
    const requirement = await createRequirement();
    const sent = await sendInvitation(requirement._id);
    const otherSent = await sendInvitation(requirement._id, otherWorkerProfile._id);
    assert.equal(otherSent.status, 201);
    const secondRequirement = await createRequirement();
    const secondSent = await sendInvitation(secondRequirement._id);
    assert.equal(secondSent.status, 201);

    const list = await call('GET', '/api/invitations/me?page=1&limit=1', {
      as: 'worker',
    });
    assert.equal(list.status, 200);
    assert.equal(list.body.data.length, 1);
    assert.equal(list.body.meta.total, 2);
    assert.equal(list.body.meta.totalPages, 2);

    const secondPage = await call('GET', '/api/invitations/me?page=2&limit=1', {
      as: 'worker',
    });
    assert.equal(secondPage.body.data.length, 1);
    assert.notEqual(list.body.data[0]._id, secondPage.body.data[0]._id);

    const otherWorkerList = await call('GET', '/api/invitations/me', {
      as: 'otherWorker',
    });
    assert.equal(otherWorkerList.body.data.length, 1);
    assert.equal(otherWorkerList.body.data[0]._id, otherSent.body.data._id);

    const foreignResponse = await call(
      'PATCH',
      `/api/invitations/${sent.body.data._id}/response`,
      { as: 'otherWorker', body: { decision: 'accepted' } },
    );
    assert.equal(foreignResponse.status, 404);

    const accepted = await call(
      'PATCH',
      `/api/invitations/${sent.body.data._id}/response`,
      { as: 'worker', body: { decision: 'accepted' } },
    );
    assert.equal(accepted.status, 200);
    assert.equal(accepted.body.data.status, 'accepted');
    assert.equal(requirements.docs.get(String(requirement._id)).vacanciesFilled, 1);

    const repeated = await call(
      'PATCH',
      `/api/invitations/${sent.body.data._id}/response`,
      { as: 'worker', body: { decision: 'rejected' } },
    );
    assert.equal(repeated.status, 409);

    const rejected = await call(
      'PATCH',
      `/api/invitations/${otherSent.body.data._id}/response`,
      { as: 'otherWorker', body: { decision: 'rejected' } },
    );
    assert.equal(rejected.status, 200);
    assert.equal(rejected.body.data.status, 'rejected');
  });

  it('lists sent invitations only for the employer that created them', async () => {
    const requirement = await createRequirement();
    const first = await sendInvitation(requirement._id);
    const secondRequirement = await createRequirement();
    const second = await sendInvitation(secondRequirement._id, otherWorkerProfile._id);
    assert.equal(first.status, 201);
    assert.equal(second.status, 201);

    const accepted = await call(
      'PATCH',
      `/api/invitations/${first.body.data._id}/response`,
      { as: 'worker', body: { decision: 'accepted' } },
    );
    assert.equal(accepted.body.data.status, 'accepted');

    const sent = await call('GET', '/api/invitations/sent?page=1&limit=1', {
      as: 'employer',
    });
    assert.equal(sent.status, 200);
    assert.equal(sent.body.data.length, 1);
    assert.equal(sent.body.meta.total, 2);
    assert.equal(sent.body.meta.totalPages, 2);

    const acceptedOnly = await call(
      'GET',
      '/api/invitations/sent?status=accepted',
      { as: 'employer' },
    );
    assert.equal(acceptedOnly.status, 200);
    assert.equal(acceptedOnly.body.data.length, 1);
    assert.equal(acceptedOnly.body.data[0]._id, first.body.data._id);

    const otherEmployerList = await call('GET', '/api/invitations/sent', {
      as: 'otherEmployer',
    });
    assert.equal(otherEmployerList.status, 200);
    assert.equal(otherEmployerList.body.data.length, 0);

    const workerAccess = await call('GET', '/api/invitations/sent', {
      as: 'worker',
    });
    assert.equal(workerAccess.status, 403);
  });

  it('prevents overfilling, expires stale invitations and rejects cancelled ones', async () => {
    const requirement = await createRequirement(1);
    const first = await sendInvitation(requirement._id);
    const second = await sendInvitation(requirement._id, otherWorkerProfile._id);

    const results = await Promise.all([
      call('PATCH', `/api/invitations/${first.body.data._id}/response`, {
        as: 'worker',
        body: { decision: 'accepted' },
      }),
      call('PATCH', `/api/invitations/${second.body.data._id}/response`, {
        as: 'otherWorker',
        body: { decision: 'accepted' },
      }),
    ]);
    assert.deepEqual(results.map((result) => result.status).sort(), [200, 409]);
    assert.equal(requirements.docs.get(String(requirement._id)).vacanciesFilled, 1);
    assert.equal(requirements.docs.get(String(requirement._id)).status, 'filled');

    const anotherRequirement = await createRequirement();
    const cancelled = await sendInvitation(anotherRequirement._id);
    const cancelResult = await call(
      'PATCH',
      `/api/invitations/${cancelled.body.data._id}/cancel`,
      { as: 'employer' },
    );
    assert.equal(cancelResult.status, 200);
    assert.equal(cancelResult.body.data.status, 'cancelled');

    const cancelledResponse = await call(
      'PATCH',
      `/api/invitations/${cancelled.body.data._id}/response`,
      { as: 'worker', body: { decision: 'accepted' } },
    );
    assert.equal(cancelledResponse.status, 409);

    const expired = await Invitation.create({
      requirement: anotherRequirement._id,
      employer: employer._id,
      workerProfile: otherWorkerProfile._id,
      expiresAt: new Date(Date.now() - 1000),
    });
    const expiredResponse = await call(
      'PATCH',
      `/api/invitations/${expired._id}/response`,
      { as: 'otherWorker', body: { decision: 'rejected' } },
    );
    assert.equal(expiredResponse.status, 409);
  });

  it('lists only the employer’s sent invitations with pagination', async () => {
    const firstRequirement = await createRequirement();
    const firstSent = await sendInvitation(firstRequirement._id);
    const secondRequirement = await createRequirement();
    const secondSent = await sendInvitation(secondRequirement._id, otherWorkerProfile._id);

    const otherRequirementResponse = await call('POST', '/api/requirements', {
      as: 'otherEmployer',
      body: validRequirement(),
    });
    assert.equal(otherRequirementResponse.status, 201);
    const otherSent = await sendInvitationAs(
      'otherEmployer',
      otherRequirementResponse.body.data._id,
      otherWorkerProfile._id,
    );
    assert.equal(otherSent.status, 201);

    const firstPage = await call('GET', '/api/invitations/sent?page=1&limit=1', {
      as: 'employer',
    });
    assert.equal(firstPage.status, 200);
    assert.equal(firstPage.body.meta.total, 2);
    assert.equal(firstPage.body.meta.totalPages, 2);
    assert.equal(firstPage.body.data.length, 1);

    const secondPage = await call('GET', '/api/invitations/sent?page=2&limit=1', {
      as: 'employer',
    });
    assert.equal(secondPage.body.data.length, 1);
    assert.notEqual(firstPage.body.data[0]._id, secondPage.body.data[0]._id);
    assert.deepEqual(
      [firstPage.body.data[0]._id, secondPage.body.data[0]._id].sort(),
      [firstSent.body.data._id, secondSent.body.data._id].sort(),
    );

    const workerResult = await call('GET', '/api/invitations/sent', { as: 'worker' });
    assert.equal(workerResult.status, 403);
    const otherEmployerResult = await call('GET', '/api/invitations/sent', {
      as: 'otherEmployer',
    });
    assert.equal(otherEmployerResult.body.data.length, 1);
    assert.equal(otherEmployerResult.body.data[0]._id, otherSent.body.data._id);
    const unauthenticated = await call('GET', '/api/invitations/sent');
    assert.equal(unauthenticated.status, 401);
  });

  it('validates invitation input and pagination', async () => {
    const requirement = await createRequirement();
    const invalidInvite = await call(
      'POST',
      `/api/requirements/${requirement._id}/invitations`,
      { as: 'employer', body: { workerProfileId: 'not-an-id' } },
    );
    assert.equal(invalidInvite.status, 400);

    const invalidPage = await call('GET', '/api/invitations/me?page=0', {
      as: 'worker',
    });
    assert.equal(invalidPage.status, 400);
    const invalidSentPage = await call('GET', '/api/invitations/sent?page=0', {
      as: 'employer',
    });
    assert.equal(invalidSentPage.status, 400);

    const invalidStatus = await call('GET', '/api/invitations/sent?status=unknown', {
      as: 'employer',
    });
    assert.equal(invalidStatus.status, 400);

    const invalidDecision = await call(
      'PATCH',
      `/api/invitations/${new mongoose.Types.ObjectId()}/response`,
      { as: 'worker', body: { decision: 'pending' } },
    );
    assert.equal(invalidDecision.status, 400);
  });
});
