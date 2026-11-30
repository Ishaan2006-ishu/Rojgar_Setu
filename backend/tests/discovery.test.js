import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { createSession } from '../src/modules/auth/auth.service.js';
import Session from '../src/modules/auth/session.model.js';
import User from '../src/modules/users/user.model.js';
import WorkerProfile from '../src/modules/workers/worker.model.js';

async function startTestServer() {
  const server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  return {
    server,
    baseUrl: `http://127.0.0.1:${server.address().port}`,
  };
}

function closeServer(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

test('worker discovery validates filters, paginates, and returns only public active profiles', async () => {
  const originals = {
    userFindById: User.findById,
    sessionCreate: Session.create,
    sessionFindOne: Session.findOne,
    countDocuments: WorkerProfile.countDocuments,
    find: WorkerProfile.find,
    findOne: WorkerProfile.findOne,
  };
  const employer = {
    _id: new mongoose.Types.ObjectId(),
    capabilities: ['employer'],
  };
  const workerOnly = {
    _id: new mongoose.Types.ObjectId(),
    capabilities: ['worker'],
  };
  const users = new Map([
    [String(employer._id), employer],
    [String(workerOnly._id), workerOnly],
  ]);
  const sessions = new Map();
  const records = [
    {
      _id: new mongoose.Types.ObjectId(),
      userId: new mongoose.Types.ObjectId(),
      occupation: 'Electrician',
      skills: ['Repairs', 'Wiring'],
      experienceYears: 5,
      expectedCompensation: { min: 500, max: 900, currency: 'INR', unit: 'day' },
      availability: [{ dayOfWeek: 2, start: '09:00', end: '17:00' }],
      location: {
        coordinates: [77.2, 28.6],
        city: 'Delhi',
        area: 'Central',
      },
      profileStatus: 'active',
    },
    {
      _id: new mongoose.Types.ObjectId(),
      occupation: 'Electrician',
      skills: ['Repairs', 'Wiring'],
      experienceYears: 6,
      expectedCompensation: { min: 600, max: 1000, currency: 'INR', unit: 'day' },
      availability: [{ dayOfWeek: 3, start: '08:00', end: '16:00' }],
      location: { area: 'Central', city: 'Delhi', coordinates: [77.2, 28.6] },
      profileStatus: 'active',
    },
  ];
  let capturedFilter;
  let capturedSkip;
  let capturedLimit;
  let detailFilter;
  let requestedFields;

  User.findById = async (id) => users.get(String(id)) ?? null;
  Session.create = async (data) => {
    const session = {
      ...data,
      _id: new mongoose.Types.ObjectId(),
      revokedAt: null,
    };
    sessions.set(String(session._id), session);
    return session;
  };
  Session.findOne = async (filter) => {
    const session = sessions.get(String(filter._id));
    if (
      !session ||
      String(session.userId) !== String(filter.userId) ||
      session.revokedAt !== null ||
      session.expiresAt <= filter.expiresAt.$gt
    ) {
      return null;
    }
    return session;
  };
  WorkerProfile.countDocuments = async (filter) => {
    capturedFilter = filter;
    return 3;
  };
  WorkerProfile.find = (filter) => {
    capturedFilter = filter;
    const query = {
      select(fields) {
        requestedFields = fields;
        return this;
      },
      skip(value) {
        capturedSkip = value;
        return this;
      },
      limit(value) {
        capturedLimit = value;
        return this;
      },
      async lean() {
        return records.slice(capturedSkip, capturedSkip + capturedLimit);
      },
    };
    return query;
  };
  WorkerProfile.findOne = (filter) => {
    detailFilter = filter;
    return {
      select(fields) {
        requestedFields = fields;
        return this;
      },
      async lean() {
        return records[0];
      },
    };
  };

  const { server, baseUrl } = await startTestServer();
  try {
    const employerToken = (await createSession(employer)).accessToken;
    const workerToken = (await createSession(workerOnly)).accessToken;
    const employerHeaders = { authorization: `Bearer ${employerToken}` };

    let response = await fetch(
      `${baseUrl}/api/discovery/workers?occupation=Electrician&skills=Repairs,Wiring&location=Delhi&minExperience=2&maxExperience=8&availability=1-3&page=2&limit=1`,
      { headers: employerHeaders },
    );
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.page, 2);
    assert.equal(result.limit, 1);
    assert.equal(result.total, 3);
    assert.equal(result.workers.length, 1);
    assert.deepEqual(capturedFilter.experienceYears, { $gte: 2, $lte: 8 });
    assert.equal(capturedFilter.profileStatus, 'active');
    assert.deepEqual(capturedFilter.availability, {
      $elemMatch: { dayOfWeek: { $gte: 1, $lte: 3 } },
    });
    assert.equal(capturedFilter.$or[0]['location.city'].$regex, 'Delhi');
    assert.equal(capturedFilter.skills.$all.length, 2);
    assert.equal(capturedSkip, 1);
    assert.equal(capturedLimit, 1);
    assert.match(requestedFields, /location\.city/);
    assert.doesNotMatch(requestedFields, /coordinates|userId/);
    assert.equal(result.workers[0].expectedCompensation.min, 600);
    assert.deepEqual(result.workers[0].location, { area: 'Central', city: 'Delhi' });
    assert.equal('userId' in result.workers[0], false);
    assert.equal('profileStatus' in result.workers[0], false);
    assert.equal('coordinates' in result.workers[0].location, false);

    response = await fetch(
      `${baseUrl}/api/discovery/workers?minExperience=9&maxExperience=2`,
      { headers: employerHeaders },
    );
    assert.equal(response.status, 400);

    response = await fetch(
      `${baseUrl}/api/discovery/workers?availability=5-2`,
      { headers: employerHeaders },
    );
    assert.equal(response.status, 400);

    response = await fetch(`${baseUrl}/api/discovery/workers/not-an-id`, {
      headers: employerHeaders,
    });
    assert.equal(response.status, 400);

    response = await fetch(`${baseUrl}/api/discovery/workers`, {
      headers: { authorization: `Bearer ${workerToken}` },
    });
    assert.equal(response.status, 403);

    const workerId = String(records[0]._id);
    response = await fetch(`${baseUrl}/api/discovery/workers/${workerId}`, {
      headers: employerHeaders,
    });
    assert.equal(response.status, 200);
    const detail = await response.json();
    assert.equal(detail.worker.occupation, 'Electrician');
    assert.equal(detail.worker.experienceYears, 5);
    assert.deepEqual(detailFilter, {
      _id: workerId,
      profileStatus: 'active',
    });
    assert.equal('coordinates' in detail.worker.location, false);
    assert.equal('userId' in detail.worker, false);
  } finally {
    User.findById = originals.userFindById;
    Session.create = originals.sessionCreate;
    Session.findOne = originals.sessionFindOne;
    WorkerProfile.countDocuments = originals.countDocuments;
    WorkerProfile.find = originals.find;
    WorkerProfile.findOne = originals.findOne;
    await closeServer(server);
  }
});
