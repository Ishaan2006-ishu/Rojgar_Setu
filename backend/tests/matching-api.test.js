import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { createSession } from '../src/modules/auth/auth.service.js';
import Session from '../src/modules/auth/session.model.js';
import Requirement from '../src/modules/requirements/requirement.model.js';
import User from '../src/modules/users/user.model.js';
import WorkerProfile from '../src/modules/workers/worker.model.js';

async function startTestServer() {
  const server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
}

function closeServer(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

test('worker job matching authenticates, ranks available jobs, and paginates', async () => {
  const originals = {
    userFindById: User.findById,
    sessionCreate: Session.create,
    sessionFindOne: Session.findOne,
    workerFindOne: WorkerProfile.findOne,
    requirementFind: Requirement.find,
  };
  const workerUser = { _id: new mongoose.Types.ObjectId(), capabilities: ['worker'] };
  const employerUser = { _id: new mongoose.Types.ObjectId(), capabilities: ['employer'] };
  const users = new Map([
    [String(workerUser._id), workerUser],
    [String(employerUser._id), employerUser],
  ]);
  const sessions = new Map();
  const workerProfile = {
    userId: workerUser._id,
    occupation: 'Electrician',
    skills: ['Wiring'],
    experienceYears: 3,
    profileStatus: 'active',
    location: { coordinates: [77.209, 28.6139], city: 'Delhi' },
    preferredRadiusKm: 10,
    availability: [],
  };
  const makeJob = (id, skills, createdAt, extras = {}) => ({
    _id: new mongoose.Types.ObjectId(id),
    employer: { _id: employerUser._id, name: 'Local Employer' },
    title: 'Electrical work',
    description: '',
    occupation: 'Electrician',
    requiredSkills: skills,
    workType: 'short_term',
    workLocation: {
      area: 'Central', city: 'Delhi', address: 'Private address',
      coordinates: [77.209, 28.6139],
    },
    schedule: { startAt: new Date('2027-01-02T10:00:00.000Z') },
    vacanciesTotal: 2,
    vacanciesFilled: 0,
    pricing: { method: 'fixed', amount: 1000, currency: 'INR', unit: 'per_day' },
    status: 'open',
    createdAt: new Date(createdAt),
    ...extras,
  });
  const jobs = [
    makeJob('000000000000000000000001', ['Wiring', 'Repairs'], '2026-12-03T00:00:00Z'),
    makeJob('000000000000000000000002', ['Wiring'], '2026-12-01T00:00:00Z'),
    makeJob('000000000000000000000003', ['Wiring'], '2026-12-03T00:00:00Z', {
      vacanciesFilled: 2,
    }),
  ];
  let requirementFilter;
  let selectedFields;

  User.findById = async (id) => users.get(String(id)) ?? null;
  Session.create = async (data) => {
    const session = { ...data, _id: new mongoose.Types.ObjectId(), revokedAt: null };
    sessions.set(String(session._id), session);
    return session;
  };
  Session.findOne = async (filter) => {
    const session = sessions.get(String(filter._id));
    return session && String(session.userId) === String(filter.userId) &&
      session.revokedAt === null && session.expiresAt > filter.expiresAt.$gt
      ? session
      : null;
  };
  WorkerProfile.findOne = async (filter) =>
    String(filter.userId) === String(workerUser._id) ? workerProfile : null;
  Requirement.find = (filter) => {
    requirementFilter = filter;
    return {
      select(fields) {
        selectedFields = fields;
        return this;
      },
      populate() {
        return this;
      },
      async lean() {
        return jobs.filter((job) =>
          filter.status === job.status && filter.occupation.$regex.test(job.occupation),
        );
      },
    };
  };

  const { server, baseUrl } = await startTestServer();
  try {
    const workerToken = (await createSession(workerUser)).accessToken;
    const employerToken = (await createSession(employerUser)).accessToken;
    let response = await fetch(`${baseUrl}/api/matching/jobs`);
    assert.equal(response.status, 401);

    response = await fetch(`${baseUrl}/api/matching/jobs`, {
      headers: { authorization: `Bearer ${employerToken}` },
    });
    assert.equal(response.status, 403);

    response = await fetch(`${baseUrl}/api/matching/jobs?page=1&limit=1`, {
      headers: { authorization: `Bearer ${workerToken}` },
    });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.success, true);
    assert.deepEqual(result.meta, { page: 1, limit: 1, total: 2, totalPages: 2 });
    assert.equal(result.data.length, 1);
    assert.deepEqual(result.data[0].match, {
      score: 100,
      reasons: ['occupation_match', 'skills_match', 'location_match'],
    });
    assert.equal(result.data[0]._id, String(jobs[1]._id));
    assert.deepEqual(result.data[0].employer, { name: 'Local Employer' });
    assert.equal('address' in result.data[0].workLocation, false);
    assert.equal('coordinates' in result.data[0].workLocation, false);
    assert.match(selectedFields, /workLocation\.coordinates/);
    assert.equal(requirementFilter.status, 'open');
    assert.equal(requirementFilter.$expr.$lt[0], '$vacanciesFilled');

    response = await fetch(`${baseUrl}/api/matching/jobs?limit=51`, {
      headers: { authorization: `Bearer ${workerToken}` },
    });
    assert.equal(response.status, 400);

    WorkerProfile.findOne = async () => null;
    response = await fetch(`${baseUrl}/api/matching/jobs`, {
      headers: { authorization: `Bearer ${workerToken}` },
    });
    assert.equal(response.status, 404);

    WorkerProfile.findOne = async () => ({ ...workerProfile, profileStatus: 'paused' });
    response = await fetch(`${baseUrl}/api/matching/jobs`, {
      headers: { authorization: `Bearer ${workerToken}` },
    });
    assert.equal(response.status, 403);

    WorkerProfile.findOne = async () => ({ ...workerProfile, occupation: '' });
    response = await fetch(`${baseUrl}/api/matching/jobs`, {
      headers: { authorization: `Bearer ${workerToken}` },
    });
    assert.equal(response.status, 409);
  } finally {
    User.findById = originals.userFindById;
    Session.create = originals.sessionCreate;
    Session.findOne = originals.sessionFindOne;
    WorkerProfile.findOne = originals.workerFindOne;
    Requirement.find = originals.requirementFind;
    await closeServer(server);
  }
});

test('employer worker matching checks ownership and returns ranked private-safe workers', async () => {
  const originals = {
    userFindById: User.findById,
    sessionCreate: Session.create,
    sessionFindOne: Session.findOne,
    requirementFindById: Requirement.findById,
    workerFind: WorkerProfile.find,
  };
  const employer = { _id: new mongoose.Types.ObjectId(), capabilities: ['employer'] };
  const otherEmployer = { _id: new mongoose.Types.ObjectId(), capabilities: ['employer'] };
  const workerUser = { _id: new mongoose.Types.ObjectId(), capabilities: ['worker'] };
  const users = new Map([
    [String(employer._id), employer],
    [String(otherEmployer._id), otherEmployer],
    [String(workerUser._id), workerUser],
  ]);
  const sessions = new Map();
  const jobId = new mongoose.Types.ObjectId();
  const job = {
    _id: jobId,
    employer: employer._id,
    occupation: 'Electrician',
    requiredSkills: ['Wiring', 'Repairs'],
    requiredExperienceYears: 4,
    workLocation: {
      area: 'Central', city: 'Delhi', coordinates: [77.209, 28.6139],
    },
    schedule: {
      startAt: new Date('2027-01-02T10:00:00.000Z'),
      endAt: new Date('2027-01-02T12:00:00.000Z'),
    },
    status: 'open',
    vacanciesTotal: 2,
    vacanciesFilled: 0,
  };
  const makeWorker = (id, overrides = {}) => ({
    _id: new mongoose.Types.ObjectId(id),
    userId: { _id: workerUser._id, name: 'Aman Worker' },
    occupation: 'Electrician',
    skills: ['Wiring', 'Repairs'],
    experienceYears: 5,
    availability: [{ dayOfWeek: 6, start: '09:00', end: '18:00' }],
    location: {
      area: 'Central', city: 'Delhi', coordinates: [77.209, 28.6139],
    },
    preferredRadiusKm: 10,
    profileStatus: 'active',
    bio: 'Personal biography',
    expectedCompensation: { min: 1000, max: 2000 },
    email: 'private@example.com',
    ...overrides,
  });
  const workers = [
    makeWorker('000000000000000000000011'),
    makeWorker('000000000000000000000012', {
      skills: ['Wiring'],
      experienceYears: 1,
      availability: [{ dayOfWeek: 0, start: '09:00', end: '18:00' }],
      location: { area: 'East', city: 'Delhi' },
    }),
    makeWorker('000000000000000000000013', { profileStatus: 'paused' }),
  ];
  let workerFilter;
  let selectedFields;
  const jobs = new Map([[String(jobId), job]]);

  User.findById = async (id) => users.get(String(id)) ?? null;
  Session.create = async (data) => {
    const session = { ...data, _id: new mongoose.Types.ObjectId(), revokedAt: null };
    sessions.set(String(session._id), session);
    return session;
  };
  Session.findOne = async (filter) => {
    const session = sessions.get(String(filter._id));
    return session && String(session.userId) === String(filter.userId) &&
      session.revokedAt === null && session.expiresAt > filter.expiresAt.$gt
      ? session
      : null;
  };
  Requirement.findById = async (id) => jobs.get(String(id)) ?? null;
  WorkerProfile.find = (filter) => {
    workerFilter = filter;
    return {
      select(fields) {
        selectedFields = fields;
        return this;
      },
      populate() {
        return this;
      },
      async lean() {
        return workers.filter((worker) =>
          worker.profileStatus === filter.profileStatus &&
          filter.occupation.$regex.test(worker.occupation),
        );
      },
    };
  };

  const { server, baseUrl } = await startTestServer();
  try {
    const employerToken = (await createSession(employer)).accessToken;
    const otherEmployerToken = (await createSession(otherEmployer)).accessToken;
    const workerToken = (await createSession(workerUser)).accessToken;
    const path = `/api/matching/workers/${jobId}`;

    let response = await fetch(`${baseUrl}${path}`);
    assert.equal(response.status, 401);

    response = await fetch(`${baseUrl}${path}`, {
      headers: { authorization: `Bearer ${workerToken}` },
    });
    assert.equal(response.status, 403);

    response = await fetch(`${baseUrl}/api/matching/workers/not-an-id`, {
      headers: { authorization: `Bearer ${employerToken}` },
    });
    assert.equal(response.status, 400);

    response = await fetch(`${baseUrl}${path}`, {
      headers: { authorization: `Bearer ${otherEmployerToken}` },
    });
    assert.equal(response.status, 403);

    response = await fetch(`${baseUrl}${path}?page=1&limit=1`, {
      headers: { authorization: `Bearer ${employerToken}` },
    });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.success, true);
    assert.deepEqual(result.meta, { page: 1, limit: 1, total: 2, totalPages: 2 });
    assert.equal(result.data.length, 1);
    assert.deepEqual(result.data[0].match, {
      score: 100,
      reasons: [
        'occupation_match', 'skills_match', 'location_match',
        'experience_match', 'availability_match',
      ],
    });
    assert.equal(result.data[0]._id, String(workers[0]._id));
    assert.deepEqual(Object.keys(result.data[0]).sort(), [
      '_id', 'experienceYears', 'location', 'match', 'name', 'occupation', 'skills',
    ]);
    assert.equal(result.data[0].name, 'Aman Worker');
    assert.equal('availability' in result.data[0], false);
    assert.deepEqual(Object.keys(result.data[0].location), ['area', 'city']);
    assert.equal('userId' in result.data[0], false);
    assert.equal('bio' in result.data[0], false);
    assert.equal('email' in result.data[0], false);
    assert.equal('expectedCompensation' in result.data[0], false);
    assert.equal(workerFilter.profileStatus, 'active');
    assert.match(selectedFields, /experienceYears/);
    assert.match(selectedFields, /location\.coordinates/);

    response = await fetch(`${baseUrl}${path}?page=2&limit=1`, {
      headers: { authorization: `Bearer ${employerToken}` },
    });
    assert.equal(response.status, 200);
    const secondPage = await response.json();
    assert.equal(secondPage.data[0]._id, String(workers[1]._id));
    assert.equal(secondPage.data[0].match.score, 63);

    response = await fetch(`${baseUrl}${path}?page=1.5`, {
      headers: { authorization: `Bearer ${employerToken}` },
    });
    assert.equal(response.status, 400);
    response = await fetch(`${baseUrl}${path}?unexpected=true`, {
      headers: { authorization: `Bearer ${employerToken}` },
    });
    assert.equal(response.status, 400);

    response = await fetch(`${baseUrl}/api/matching/workers/${new mongoose.Types.ObjectId()}`, {
      headers: { authorization: `Bearer ${employerToken}` },
    });
    assert.equal(response.status, 404);

    jobs.set(String(jobId), { ...job, occupation: '' });
    response = await fetch(`${baseUrl}${path}`, {
      headers: { authorization: `Bearer ${employerToken}` },
    });
    assert.equal(response.status, 409);

    jobs.set(String(jobId), { ...job, vacanciesFilled: job.vacanciesTotal });
    response = await fetch(`${baseUrl}${path}`, {
      headers: { authorization: `Bearer ${employerToken}` },
    });
    assert.equal(response.status, 409);
  } finally {
    User.findById = originals.userFindById;
    Session.create = originals.sessionCreate;
    Session.findOne = originals.sessionFindOne;
    Requirement.findById = originals.requirementFindById;
    WorkerProfile.find = originals.workerFind;
    await closeServer(server);
  }
});
