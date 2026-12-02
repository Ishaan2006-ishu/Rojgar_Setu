import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { createSession } from '../src/modules/auth/auth.service.js';
import Session from '../src/modules/auth/session.model.js';
import Requirement from '../src/modules/requirements/requirement.model.js';
import User from '../src/modules/users/user.model.js';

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

function createFindQuery(records, { onSelect, onSort, onSkip, onLimit }) {
  let skip = 0;
  let limit = records.length;
  return {
    select(fields) {
      onSelect(fields);
      return this;
    },
    sort(value) {
      onSort(value);
      return this;
    },
    skip(value) {
      skip = value;
      onSkip(value);
      return this;
    },
    limit(value) {
      limit = value;
      onLimit(value);
      return this;
    },
    async lean() {
      return records.slice(skip, skip + limit);
    },
  };
}

test('job discovery validates, filters, paginates, and returns public open jobs', async () => {
  const originals = {
    userFindById: User.findById,
    sessionCreate: Session.create,
    sessionFindOne: Session.findOne,
    requirementCountDocuments: Requirement.countDocuments,
    requirementFind: Requirement.find,
    requirementFindOne: Requirement.findOne,
  };
  const worker = {
    _id: new mongoose.Types.ObjectId(),
    capabilities: ['worker'],
  };
  const employer = {
    _id: new mongoose.Types.ObjectId(),
    capabilities: ['employer'],
  };
  const users = new Map([
    [String(worker._id), worker],
    [String(employer._id), employer],
  ]);
  const sessions = new Map();
  const fixedJob = {
    _id: new mongoose.Types.ObjectId(),
    employer: new mongoose.Types.ObjectId(),
    title: 'Emergency repair work',
    description: 'Repair electrical wiring in a community building.',
    occupation: 'Electrician',
    requiredSkills: ['Wiring', 'Repairs'],
    workType: 'short_term',
    workLocation: {
      area: 'Central',
      city: 'Delhi',
      address: 'Private street address',
      coordinates: [77.2, 28.6],
    },
    schedule: {
      startAt: new Date('2027-01-02T09:00:00.000Z'),
      durationHours: 8,
    },
    vacanciesTotal: 2,
    vacanciesFilled: 1,
    pricing: {
      method: 'fixed',
      amount: 1200,
      currency: 'INR',
      unit: 'per_day',
    },
    status: 'open',
    createdAt: new Date('2026-11-29T09:00:00.000Z'),
  };
  const openToOffersJob = {
    ...fixedJob,
    _id: new mongoose.Types.ObjectId(),
    title: 'Open to offers repair work',
    pricing: {
      method: 'open_to_offers',
      currency: 'INR',
      unit: 'per_job',
    },
  };
  const differentUnitJob = {
    ...fixedJob,
    _id: new mongoose.Types.ObjectId(),
    title: 'Electrical repair by the hour',
    workType: 'permanent',
    pricing: { ...fixedJob.pricing, unit: 'per_hour' },
  };
  const differentCurrencyJob = {
    ...fixedJob,
    _id: new mongoose.Types.ObjectId(),
    title: 'Emergency repair work in another currency',
    pricing: { ...fixedJob.pricing, currency: 'USD' },
  };
  const fullJob = {
    ...fixedJob,
    _id: new mongoose.Types.ObjectId(),
    title: 'Fully staffed job',
    vacanciesFilled: 2,
  };
  const closedJob = {
    ...fixedJob,
    _id: new mongoose.Types.ObjectId(),
    title: 'Closed job',
    status: 'closed',
  };
  const pausedJob = {
    ...fixedJob,
    _id: new mongoose.Types.ObjectId(),
    title: 'Paused job',
    status: 'paused',
  };
  const filledStatusJob = {
    ...fixedJob,
    _id: new mongoose.Types.ObjectId(),
    title: 'Filled status job',
    status: 'filled',
  };
  const unknownVacancyCountJob = {
    ...fixedJob,
    _id: new mongoose.Types.ObjectId(),
    title: 'Unknown vacancy count job',
  };
  delete unknownVacancyCountJob.vacanciesFilled;
  const records = [
    fixedJob,
    openToOffersJob,
    differentUnitJob,
    differentCurrencyJob,
    fullJob,
    closedJob,
    pausedJob,
    filledStatusJob,
    unknownVacancyCountJob,
  ];
  const availableRecords = records.filter(
    (record) =>
      record.status === 'open' &&
      Number.isFinite(record.vacanciesFilled) &&
      Number.isFinite(record.vacanciesTotal) &&
      record.vacanciesFilled < record.vacanciesTotal,
  );
  const matchesFilters = (record, filter) => {
    if (filter.workType && record.workType !== filter.workType) return false;
    if (filter['pricing.unit'] && record.pricing.unit !== filter['pricing.unit']) {
      return false;
    }
    if (
      filter['pricing.currency'] &&
      record.pricing.currency !== filter['pricing.currency']
    ) {
      return false;
    }
    const amountFilter = filter['pricing.amount'];
    if (amountFilter) {
      if (typeof record.pricing.amount !== 'number') return false;
      if (
        amountFilter.$gte !== undefined &&
        record.pricing.amount < amountFilter.$gte
      ) {
        return false;
      }
      if (
        amountFilter.$lte !== undefined &&
        record.pricing.amount > amountFilter.$lte
      ) {
        return false;
      }
    }
    return true;
  };
  let listFilter;
  let detailFilter;
  let selectedFields;
  let listSkip;
  let listLimit;
  let listSort;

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
  Requirement.countDocuments = async (filter) => {
    listFilter = filter;
    return availableRecords.filter((record) => matchesFilters(record, filter)).length;
  };
  Requirement.find = (filter) => {
    listFilter = filter;
    const matchingRecords = availableRecords.filter((record) =>
      matchesFilters(record, filter),
    );
    return createFindQuery(matchingRecords, {
      onSelect: (fields) => {
        selectedFields = fields;
      },
      onSort: (value) => {
        listSort = value;
      },
      onSkip: (value) => {
        listSkip = value;
      },
      onLimit: (value) => {
        listLimit = value;
      },
    });
  };
  Requirement.findOne = (filter) => {
    detailFilter = filter;
    const job = records.find(
      (record) =>
        String(record._id) === String(filter._id) &&
        record.status === 'open' &&
        (record.vacanciesFilled ?? 0) < record.vacanciesTotal,
    );
    return {
      select(fields) {
        selectedFields = fields;
        return this;
      },
      async lean() {
        return job ?? null;
      },
    };
  };

  const { server, baseUrl } = await startTestServer();
  try {
    const workerToken = (await createSession(worker)).accessToken;
    const employerToken = (await createSession(employer)).accessToken;
    const workerHeaders = { authorization: `Bearer ${workerToken}` };
    const employerHeaders = { authorization: `Bearer ${employerToken}` };

    let response = await fetch(`${baseUrl}/api/discovery/jobs`, {
      headers: workerHeaders,
    });
    assert.equal(response.status, 200);
    const defaultResult = await response.json();
    assert.deepEqual(defaultResult.meta, {
      page: 1,
      limit: 20,
      total: 4,
      totalPages: 1,
    });

    response = await fetch(`${baseUrl}/api/discovery/jobs`);
    assert.equal(response.status, 401);

    response = await fetch(`${baseUrl}/api/discovery/jobs`, {
      headers: employerHeaders,
    });
    assert.equal(response.status, 403);

    const filteredUrl = new URL(`${baseUrl}/api/discovery/jobs`);
    filteredUrl.search = new URLSearchParams({
      occupation: 'Electrician',
      skills: 'Wiring,Repairs',
      location: 'Delhi',
      minCompensation: '1000',
      maxCompensation: '1500',
      compensationUnit: 'per_day',
      compensationCurrency: 'INR',
      workType: 'short_term',
      keyword: 'Emergency',
      lat: '28.6',
      lng: '77.2',
      radiusKm: '5',
      page: '1',
      limit: '10',
    });
    response = await fetch(filteredUrl, { headers: workerHeaders });
    assert.equal(response.status, 200);
    const filteredResult = await response.json();
    assert.equal(filteredResult.success, true);
    assert.equal(filteredResult.meta.total, 1);
    assert.deepEqual(filteredResult.meta, {
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
    });
    assert.equal(filteredResult.data.length, 1);
    assert.equal(filteredResult.data[0]._id, String(fixedJob._id));
    assert.equal(filteredResult.data[0].workType, 'short_term');
    assert.equal(listFilter.status, 'open');
    assert.deepEqual(listFilter.$expr, {
      $lt: ['$vacanciesFilled', '$vacanciesTotal'],
    });
    assert.deepEqual(listFilter.vacanciesFilled, { $exists: true });
    assert.deepEqual(listFilter.vacanciesTotal, { $exists: true });
    assert.deepEqual(listFilter['pricing.amount'], { $gte: 1000, $lte: 1500 });
    assert.equal(listFilter.workType, 'short_term');
    assert.equal(listFilter['pricing.unit'], 'per_day');
    assert.equal(listFilter['pricing.currency'], 'INR');
    assert.deepEqual(listFilter.workLocation, {
      $geoWithin: { $centerSphere: [[77.2, 28.6], 5 / 6378.1] },
    });
    assert.deepEqual(listFilter['workLocation.coordinates'], { $exists: true });
    assert.equal(listFilter.occupation.$options, 'i');
    assert.equal(listFilter.occupation.$regex, 'Electrician');
    assert.equal(listFilter.requiredSkills.$all.length, 2);
    assert.ok(listFilter.requiredSkills.$all.every((skill) => skill instanceof RegExp));
    assert.equal(listFilter.$and.length, 2);
    assert.equal(listFilter.$and[0].$or[0]['workLocation.area'].$regex, 'Delhi');
    assert.equal(listFilter.$and[1].$or[0].title.$regex, 'Emergency');
    assert.equal(listFilter.$and[1].$or[0].title.$options, 'i');

    const publicJob = filteredResult.data[0];
    assert.deepEqual(Object.keys(publicJob.workLocation), ['area', 'city']);
    assert.equal('employer' in publicJob, false);
    assert.equal('address' in publicJob.workLocation, false);
    assert.equal('coordinates' in publicJob.workLocation, false);
    assert.doesNotMatch(selectedFields, /employer|address|coordinates|userId/);

    response = await fetch(
      `${baseUrl}/api/discovery/jobs?limit=10`,
      { headers: workerHeaders },
    );
    assert.equal(response.status, 200);
    const availableResult = await response.json();
    assert.equal(availableResult.data.length, 4);
    assert.equal(
      availableResult.data.some(
        (job) =>
          [
            fullJob,
            closedJob,
            pausedJob,
            filledStatusJob,
            unknownVacancyCountJob,
          ].some((unavailable) => job._id === String(unavailable._id)),
      ),
      false,
    );

    response = await fetch(
      `${baseUrl}/api/discovery/jobs?workType=short_term`,
      { headers: workerHeaders },
    );
    assert.equal(response.status, 200);
    const workTypeResult = await response.json();
    assert.equal(workTypeResult.meta.total, 3);
    assert.ok(workTypeResult.data.every((job) => job.workType === 'short_term'));
    assert.equal(listFilter.workType, 'short_term');

    response = await fetch(
      `${baseUrl}/api/discovery/jobs?lat=-33.8&lng=151.2&radiusKm=10`,
      { headers: workerHeaders },
    );
    assert.equal(response.status, 200);
    assert.deepEqual(listFilter.workLocation, {
      $geoWithin: { $centerSphere: [[151.2, -33.8], 10 / 6378.1] },
    });

    const pageUrl = new URL(`${baseUrl}/api/discovery/jobs?page=2&limit=1`);
    response = await fetch(pageUrl, { headers: workerHeaders });
    assert.equal(response.status, 200);
    const pageResult = await response.json();
    assert.deepEqual(pageResult.meta, {
      page: 2,
      limit: 1,
      total: 4,
      totalPages: 4,
    });
    assert.equal(pageResult.data.length, 1);
    assert.equal(pageResult.data[0]._id, String(openToOffersJob._id));
    assert.equal('amount' in pageResult.data[0].pricing, false);
    assert.equal(listSkip, 1);
    assert.equal(listLimit, 1);
    assert.deepEqual(listSort, { createdAt: -1, _id: -1 });

    response = await fetch(
      `${baseUrl}/api/discovery/jobs?minCompensation=1000&compensationUnit=per_day&compensationCurrency=INR`,
      { headers: workerHeaders },
    );
    assert.equal(response.status, 200);
    const compensationResult = await response.json();
    assert.equal(compensationResult.meta.total, 1);
    assert.deepEqual(listFilter['pricing.amount'], { $gte: 1000 });
    assert.equal(listFilter['pricing.unit'], 'per_day');
    assert.equal(listFilter['pricing.currency'], 'INR');
    assert.equal(
      compensationResult.data.some((job) => job.pricing.amount === undefined),
      false,
    );
    assert.equal(
      compensationResult.data.some((job) => job.pricing.unit !== 'per_day'),
      false,
    );

    response = await fetch(
      `${baseUrl}/api/discovery/jobs?minCompensation=2000&maxCompensation=1000&compensationUnit=per_day&compensationCurrency=INR`,
      { headers: workerHeaders },
    );
    assert.equal(response.status, 400);

    for (const invalidQuery of [
      'workType=casual',
      'minCompensation=1000',
      'minCompensation=1000&compensationUnit=per_hour',
      'minCompensation=1000&compensationCurrency=INR',
      'compensationUnit=fortnight',
      'compensationCurrency=US',
      'lat=28.6',
      'lat=91&lng=77.2&radiusKm=5',
      'lat=28.6&lng=77.2',
      'radiusKm=5',
    ]) {
      response = await fetch(`${baseUrl}/api/discovery/jobs?${invalidQuery}`, {
        headers: workerHeaders,
      });
      assert.equal(response.status, 400, invalidQuery);
    }

    response = await fetch(
      `${baseUrl}/api/discovery/jobs?limit=51`,
      { headers: workerHeaders },
    );
    assert.equal(response.status, 400);

    response = await fetch(
      `${baseUrl}/api/discovery/jobs?minCompensation=-1`,
      { headers: workerHeaders },
    );
    assert.equal(response.status, 400);

    response = await fetch(
      `${baseUrl}/api/discovery/jobs?skills=Wiring,,Repairs`,
      { headers: workerHeaders },
    );
    assert.equal(response.status, 400);

    response = await fetch(
      `${baseUrl}/api/discovery/jobs?page=1.5`,
      { headers: workerHeaders },
    );
    assert.equal(response.status, 400);

    response = await fetch(
      `${baseUrl}/api/discovery/jobs?unexpected=value`,
      { headers: workerHeaders },
    );
    assert.equal(response.status, 400);

    response = await fetch(`${baseUrl}/api/discovery/jobs/not-an-id`, {
      headers: workerHeaders,
    });
    assert.equal(response.status, 400);

    response = await fetch(
      `${baseUrl}/api/discovery/jobs/${fixedJob._id}`,
      { headers: workerHeaders },
    );
    assert.equal(response.status, 200);
    const detailResult = await response.json();
    assert.equal(detailResult.data._id, String(fixedJob._id));
    assert.equal(detailFilter.status, 'open');
    assert.deepEqual(detailFilter.$expr, {
      $lt: ['$vacanciesFilled', '$vacanciesTotal'],
    });
    assert.equal('employer' in detailResult.data, false);
    assert.equal('address' in detailResult.data.workLocation, false);
    assert.equal('coordinates' in detailResult.data.workLocation, false);

    response = await fetch(
      `${baseUrl}/api/discovery/jobs/${new mongoose.Types.ObjectId()}`,
      { headers: workerHeaders },
    );
    assert.equal(response.status, 404);

    for (const unavailableJob of [
      fullJob,
      closedJob,
      pausedJob,
      filledStatusJob,
    ]) {
      response = await fetch(
        `${baseUrl}/api/discovery/jobs/${unavailableJob._id}`,
        { headers: workerHeaders },
      );
      assert.equal(response.status, 404);
    }
  } finally {
    User.findById = originals.userFindById;
    Session.create = originals.sessionCreate;
    Session.findOne = originals.sessionFindOne;
    Requirement.countDocuments = originals.requirementCountDocuments;
    Requirement.find = originals.requirementFind;
    Requirement.findOne = originals.requirementFindOne;
    await closeServer(server);
  }
});
