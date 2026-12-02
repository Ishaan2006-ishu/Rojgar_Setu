import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { createSession } from '../src/modules/auth/auth.service.js';
import Session from '../src/modules/auth/session.model.js';
import Requirement from '../src/modules/requirements/requirement.model.js';
import User from '../src/modules/users/user.model.js';

// In-memory stand-ins for the Mongoose calls the requirements module makes,
// following the stubbing approach used in profile.test.js.

function getPath(doc, path) {
  return path.split('.').reduce((value, key) => value?.[key], doc.toObject());
}

function matches(doc, filter) {
  return Object.entries(filter).every(([path, expected]) => {
    const actual = getPath(doc, path);
    if (expected instanceof RegExp) return expected.test(actual);
    if (expected && typeof expected === 'object' && '$lte' in expected) {
      return actual <= expected.$lte;
    }
    return String(actual) === String(expected);
  });
}

function createRequirementStore() {
  const docs = new Map();
  const originals = {};
  const methods = ['create', 'findById', 'find', 'countDocuments', 'findOneAndUpdate'];
  let clock = Date.now();

  return {
    docs,
    install() {
      for (const name of methods) originals[name] = Requirement[name];

      Requirement.create = async (data) => {
        const doc = new Requirement(data);
        await doc.validate();
        clock += 1000;
        doc.createdAt = new Date(clock);
        doc.updatedAt = doc.createdAt;
        docs.set(String(doc._id), doc);
        return doc;
      };
      Requirement.findById = async (id) => docs.get(String(id)) ?? null;
      Requirement.countDocuments = async (filter) =>
        [...docs.values()].filter((doc) => matches(doc, filter)).length;
      Requirement.find = (filter) => {
        let skip = 0;
        let limit = Infinity;
        const query = {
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
      Requirement.findOneAndUpdate = async (filter, update) => {
        const doc = [...docs.values()].find((candidate) => matches(candidate, filter));
        if (!doc) return null;
        doc.set(update.$set);
        return doc;
      };
    },
    restore() {
      for (const name of methods) Requirement[name] = originals[name];
    },
  };
}

function futureIso(hoursFromNow) {
  return new Date(Date.now() + hoursFromNow * 3_600_000).toISOString();
}

function validRequirement(overrides = {}) {
  return {
    title: 'Need a plumber for kitchen sink',
    description: 'Leaking pipe under the sink.',
    occupation: 'Plumber',
    requiredSkills: ['Pipe fitting', 'pipe fitting', 'Leak repair'],
    workType: 'on_demand',
    workLocation: { area: 'Sector 21', city: 'Noida', coordinates: [77.33, 28.57] },
    schedule: { startAt: futureIso(24), endAt: futureIso(27), durationHours: 3 },
    vacanciesTotal: 2,
    pricing: { method: 'fixed', amount: 800, unit: 'per_job' },
    ...overrides,
  };
}

describe('requirements API', () => {
  const store = createRequirementStore();
  const users = new Map();
  const sessions = new Map();
  const originals = {
    userFindById: User.findById,
    sessionCreate: Session.create,
    sessionFindOne: Session.findOne,
  };
  let server;
  let baseUrl;
  const tokens = {};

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

  const employerA = makeUser('employer-a', ['employer']);
  const employerB = makeUser('employer-b', ['worker', 'employer']);
  const worker = makeUser('worker', ['worker']);

  async function call(method, path, { as, body } = {}) {
    const headers = {};
    if (as) headers.authorization = `Bearer ${tokens[as]}`;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const response = await fetch(`${baseUrl}/api/requirements${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }

  const createAs = async (as, overrides) => {
    const result = await call('POST', '', { as, body: validRequirement(overrides) });
    assert.equal(result.status, 201, JSON.stringify(result.body));
    return result.body.data;
  };

  before(async () => {
    store.install();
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

    tokens.employerA = (await createSession(employerA)).accessToken;
    tokens.employerB = (await createSession(employerB)).accessToken;
    tokens.worker = (await createSession(worker)).accessToken;
  });

  after(async () => {
    store.restore();
    User.findById = originals.userFindById;
    Session.create = originals.sessionCreate;
    Session.findOne = originals.sessionFindOne;
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  });

  beforeEach(() => store.docs.clear());

  describe('authentication and authorization', () => {
    it('returns 401 without a token on every route', async () => {
      const id = new mongoose.Types.ObjectId();
      for (const [method, path] of [
        ['POST', ''],
        ['GET', ''],
        ['GET', '/my'],
        ['GET', `/${id}`],
        ['PATCH', `/${id}`],
        ['PATCH', `/${id}/close`],
      ]) {
        const result = await call(method, path, { body: method === 'GET' ? undefined : {} });
        assert.equal(result.status, 401, `${method} ${path}`);
        assert.equal(result.body.success, false);
      }
    });

    it('returns 403 when a non-employer creates, lists own, updates or closes', async () => {
      const created = await createAs('employerA');

      let result = await call('POST', '', { as: 'worker', body: validRequirement() });
      assert.equal(result.status, 403);
      assert.equal(result.body.error.code, 'FORBIDDEN');

      result = await call('POST', '', { as: 'worker', body: {} });
      assert.equal(result.status, 403, 'capability is checked before body validation');

      result = await call('GET', '/my', { as: 'worker' });
      assert.equal(result.status, 403);
      result = await call('PATCH', `/${created._id}`, { as: 'worker', body: { title: 'Hijacked title' } });
      assert.equal(result.status, 403);
      result = await call('PATCH', `/${created._id}/close`, { as: 'worker', body: {} });
      assert.equal(result.status, 403);
    });

    it('returns 403 when another employer updates or closes', async () => {
      const created = await createAs('employerA');

      let result = await call('PATCH', `/${created._id}`, { as: 'employerB', body: { title: 'Not mine' } });
      assert.equal(result.status, 403);
      assert.equal(result.body.error.code, 'FORBIDDEN');

      result = await call('PATCH', `/${created._id}/close`, { as: 'employerB', body: {} });
      assert.equal(result.status, 403);
      assert.equal(store.docs.get(created._id).status, 'open');
    });
  });

  describe('POST /api/requirements', () => {
    it('creates a fixed-price requirement owned by the caller', async () => {
      const result = await call('POST', '', {
        as: 'employerA',
        body: validRequirement({ employer: undefined, title: '  Need a plumber  ' }),
      });
      assert.equal(result.status, 201);
      assert.equal(result.body.success, true);
      const data = result.body.data;
      assert.equal(data.employer, String(employerA._id));
      assert.equal(data.title, 'Need a plumber');
      assert.equal(data.status, 'open');
      assert.equal(data.vacanciesFilled, 0);
      assert.deepEqual(data.requiredSkills, ['Pipe fitting', 'Leak repair']);
      assert.deepEqual(data.pricing, { method: 'fixed', amount: 800, currency: 'INR', unit: 'per_job' });
      assert.equal(data.workLocation.type, 'Point');
    });

    it('stores optional required experience for matching', async () => {
      const data = await createAs('employerA', { requiredExperienceYears: 2.5 });
      assert.equal(data.requiredExperienceYears, 2.5);
    });

    it('validates required experience bounds', async () => {
      for (const requiredExperienceYears of [-1, 101, '2']) {
        const result = await call('POST', '', {
          as: 'employerA',
          body: validRequirement({ requiredExperienceYears }),
        });
        assert.equal(result.status, 400, `requiredExperienceYears=${requiredExperienceYears}`);
        assert.ok(
          result.body.error.details.some((detail) => detail.field === 'requiredExperienceYears'),
        );
      }
    });

    it('creates open_to_offers without an amount', async () => {
      const data = await createAs('employerA', { pricing: { method: 'open_to_offers' } });
      assert.equal(data.pricing.method, 'open_to_offers');
      assert.equal(data.pricing.amount, undefined);
    });

    it('creates negotiable with or without an amount', async () => {
      const withAmount = await createAs('employerA', { pricing: { method: 'negotiable', amount: 500 } });
      assert.equal(withAmount.pricing.amount, 500);
      const withoutAmount = await createAs('employerA', { pricing: { method: 'negotiable' } });
      assert.equal(withoutAmount.pricing.amount, undefined);
    });

    it('rejects fixed pricing without a positive amount', async () => {
      for (const pricing of [{ method: 'fixed' }, { method: 'fixed', amount: 0 }]) {
        const result = await call('POST', '', { as: 'employerA', body: validRequirement({ pricing }) });
        assert.equal(result.status, 400);
        assert.equal(result.body.error.code, 'VALIDATION_ERROR');
        assert.equal(result.body.error.details[0].field, 'pricing.amount');
      }
    });

    it('rejects an amount on open_to_offers and an unknown pricing method', async () => {
      let result = await call('POST', '', {
        as: 'employerA',
        body: validRequirement({ pricing: { method: 'open_to_offers', amount: 100 } }),
      });
      assert.equal(result.status, 400);
      result = await call('POST', '', {
        as: 'employerA',
        body: validRequirement({ pricing: { method: 'barter' } }),
      });
      assert.equal(result.status, 400);
      assert.equal(result.body.error.details[0].field, 'pricing.method');
    });

    it('rejects vacanciesTotal below 1 or non-integer', async () => {
      for (const vacanciesTotal of [0, -1, 1.5, '2']) {
        const result = await call('POST', '', { as: 'employerA', body: validRequirement({ vacanciesTotal }) });
        assert.equal(result.status, 400, `vacanciesTotal=${vacanciesTotal}`);
        assert.equal(result.body.error.details[0].field, 'vacanciesTotal');
      }
    });

    it('requires a supported work type', async () => {
      let result = await call('POST', '', {
        as: 'employerA',
        body: validRequirement({ workType: 'temporary' }),
      });
      assert.equal(result.status, 400);
      assert.equal(result.body.error.details[0].field, 'workType');

      result = await call('POST', '', {
        as: 'employerA',
        body: validRequirement({ workType: undefined }),
      });
      assert.equal(result.status, 400);
      assert.ok(result.body.error.details.some((detail) => detail.field === 'workType'));
    });

    it('rejects missing required fields with field-level details', async () => {
      const result = await call('POST', '', { as: 'employerA', body: {} });
      assert.equal(result.status, 400);
      const fields = result.body.error.details.map((detail) => detail.field).sort();
      assert.deepEqual(fields, ['occupation', 'pricing', 'schedule', 'title', 'vacanciesTotal', 'workLocation', 'workType']);
    });

    it('rejects a start in the past and an end before the start', async () => {
      let result = await call('POST', '', {
        as: 'employerA',
        body: validRequirement({ schedule: { startAt: futureIso(-1) } }),
      });
      assert.equal(result.status, 400);
      assert.equal(result.body.error.details[0].field, 'schedule.startAt');

      result = await call('POST', '', {
        as: 'employerA',
        body: validRequirement({ schedule: { startAt: futureIso(5), endAt: futureIso(4) } }),
      });
      assert.equal(result.status, 400);
      assert.equal(result.body.error.details[0].field, 'schedule.endAt');
    });

    it('rejects protected fields and strips unknown ones', async () => {
      let result = await call('POST', '', {
        as: 'employerA',
        body: validRequirement({ status: 'closed', vacanciesFilled: 5 }),
      });
      assert.equal(result.status, 400);
      assert.deepEqual(
        result.body.error.details.map((detail) => detail.field).sort(),
        ['status', 'vacanciesFilled'],
      );

      result = await call('POST', '', { as: 'employerA', body: validRequirement({ hacker: true }) });
      assert.equal(result.status, 201);
      assert.equal(result.body.data.hacker, undefined);
    });
  });

  describe('GET /api/requirements', () => {
    it('returns only open requirements, newest first, paginated', async () => {
      const first = await createAs('employerA', { title: 'First job' });
      const second = await createAs('employerB', { title: 'Second job' });
      const third = await createAs('employerA', { title: 'Third job' });
      const closed = await createAs('employerB', { title: 'Closed job' });
      await call('PATCH', `/${closed._id}/close`, { as: 'employerB', body: {} });

      let result = await call('GET', '?limit=2', { as: 'worker' });
      assert.equal(result.status, 200);
      assert.deepEqual(result.body.data.map((item) => item._id), [third._id, second._id]);
      assert.deepEqual(result.body.meta, { page: 1, limit: 2, total: 3, totalPages: 2 });

      result = await call('GET', '?page=2&limit=2', { as: 'worker' });
      assert.deepEqual(result.body.data.map((item) => item._id), [first._id]);

      result = await call('GET', '?limit=500', { as: 'worker' });
      assert.equal(result.body.meta.limit, 50);
      assert.ok(result.body.data.every((item) => item.status === 'open'));
    });

    it('filters by occupation (case-insensitive) and pricing method', async () => {
      await createAs('employerA', { occupation: 'Plumber' });
      await createAs('employerA', { occupation: 'Electrician', pricing: { method: 'negotiable' } });

      let result = await call('GET', '?occupation=plumber', { as: 'worker' });
      assert.equal(result.body.meta.total, 1);
      assert.equal(result.body.data[0].occupation, 'Plumber');

      result = await call('GET', '?pricingMethod=negotiable', { as: 'worker' });
      assert.equal(result.body.meta.total, 1);
      assert.equal(result.body.data[0].occupation, 'Electrician');
    });

    it('rejects invalid pagination and filters', async () => {
      for (const query of ['?page=0', '?limit=abc', '?pricingMethod=free', '?page=1&page=2']) {
        const result = await call('GET', query, { as: 'worker' });
        assert.equal(result.status, 400, query);
        assert.equal(result.body.error.code, 'VALIDATION_ERROR');
      }
    });
  });

  describe('GET /api/requirements/my', () => {
    it('returns only the caller’s requirements across statuses with a status filter', async () => {
      const open = await createAs('employerA');
      const closed = await createAs('employerA');
      await createAs('employerB');
      await call('PATCH', `/${closed._id}/close`, { as: 'employerA', body: {} });

      let result = await call('GET', '/my', { as: 'employerA' });
      assert.equal(result.status, 200);
      assert.equal(result.body.meta.total, 2);
      assert.ok(result.body.data.every((item) => item.employer === String(employerA._id)));

      result = await call('GET', '/my?status=closed', { as: 'employerA' });
      assert.deepEqual(result.body.data.map((item) => item._id), [closed._id]);
      result = await call('GET', '/my?status=open', { as: 'employerA' });
      assert.deepEqual(result.body.data.map((item) => item._id), [open._id]);

      result = await call('GET', '/my?status=archived', { as: 'employerA' });
      assert.equal(result.status, 400);
    });
  });

  describe('GET /api/requirements/:id', () => {
    it('returns 200, 400 for a malformed id and 404 for a missing one', async () => {
      const created = await createAs('employerA');
      let result = await call('GET', `/${created._id}`, { as: 'worker' });
      assert.equal(result.status, 200);
      assert.equal(result.body.data._id, created._id);

      result = await call('GET', '/not-an-id', { as: 'worker' });
      assert.equal(result.status, 400);
      assert.equal(result.body.error.code, 'VALIDATION_ERROR');

      result = await call('GET', `/${new mongoose.Types.ObjectId()}`, { as: 'worker' });
      assert.equal(result.status, 404);
      assert.equal(result.body.error.code, 'NOT_FOUND');
    });

    it('hides closed requirements from everyone except the owner', async () => {
      const created = await createAs('employerA');
      await call('PATCH', `/${created._id}/close`, { as: 'employerA', body: {} });

      assert.equal((await call('GET', `/${created._id}`, { as: 'worker' })).status, 404);
      assert.equal((await call('GET', `/${created._id}`, { as: 'employerA' })).status, 200);
    });
  });

  describe('PATCH /api/requirements/:id', () => {
    it('lets the owner update whitelisted fields and merges nested objects', async () => {
      const created = await createAs('employerA');
      const result = await call('PATCH', `/${created._id}`, {
        as: 'employerA',
        body: {
          title: 'Updated title',
          vacanciesTotal: 4,
          workLocation: { address: 'House 12' },
          pricing: { amount: 950 },
        },
      });
      assert.equal(result.status, 200);
      const data = result.body.data;
      assert.equal(data.title, 'Updated title');
      assert.equal(data.vacanciesTotal, 4);
      assert.equal(data.workLocation.area, 'Sector 21');
      assert.equal(data.workLocation.address, 'House 12');
      assert.deepEqual(data.pricing, { method: 'fixed', amount: 950, currency: 'INR', unit: 'per_job' });
    });

    it('re-validates pricing on the merged result', async () => {
      const created = await createAs('employerA', { pricing: { method: 'negotiable' } });
      let result = await call('PATCH', `/${created._id}`, { as: 'employerA', body: { pricing: { method: 'fixed' } } });
      assert.equal(result.status, 400);
      assert.equal(result.body.error.details[0].field, 'pricing.amount');

      const fixed = await createAs('employerA');
      result = await call('PATCH', `/${fixed._id}`, {
        as: 'employerA',
        body: { pricing: { method: 'open_to_offers' } },
      });
      assert.equal(result.status, 200);
      assert.equal(result.body.data.pricing.amount, undefined, 'stale amount dropped');

      result = await call('PATCH', `/${fixed._id}`, {
        as: 'employerA',
        body: { schedule: { endAt: futureIso(1) } },
      });
      assert.equal(result.status, 400, 'end before existing start');
    });

    it('rejects changes to employer, status or vacanciesFilled and empty bodies', async () => {
      const created = await createAs('employerA');
      for (const body of [
        { employer: String(employerB._id) },
        { status: 'closed' },
        { vacanciesFilled: 1 },
        {},
        { notAField: 1 },
      ]) {
        const result = await call('PATCH', `/${created._id}`, { as: 'employerA', body });
        assert.equal(result.status, 400, JSON.stringify(body));
      }
      const stored = store.docs.get(created._id);
      assert.equal(String(stored.employer), String(employerA._id));
      assert.equal(stored.status, 'open');
      assert.equal(stored.vacanciesFilled, 0);
    });

    it('rejects reducing vacanciesTotal below vacanciesFilled with 409', async () => {
      const created = await createAs('employerA', { vacanciesTotal: 5 });
      store.docs.get(created._id).vacanciesFilled = 3;

      let result = await call('PATCH', `/${created._id}`, { as: 'employerA', body: { vacanciesTotal: 2 } });
      assert.equal(result.status, 409);
      assert.equal(result.body.error.details[0].field, 'vacanciesTotal');

      result = await call('PATCH', `/${created._id}`, { as: 'employerA', body: { vacanciesTotal: 3 } });
      assert.equal(result.status, 200);
    });

    it('returns 409 when updating a closed requirement', async () => {
      const created = await createAs('employerA');
      await call('PATCH', `/${created._id}/close`, { as: 'employerA', body: {} });
      const result = await call('PATCH', `/${created._id}`, { as: 'employerA', body: { title: 'Too late now' } });
      assert.equal(result.status, 409);
      assert.equal(result.body.error.code, 'CONFLICT');
    });
  });

  describe('PATCH /api/requirements/:id/close', () => {
    it('lets the owner close with a reason, and returns 409 the second time', async () => {
      const created = await createAs('employerA');
      let result = await call('PATCH', `/${created._id}/close`, {
        as: 'employerA',
        body: { reason: '  Hired someone  ' },
      });
      assert.equal(result.status, 200);
      assert.equal(result.body.data.status, 'closed');
      assert.equal(result.body.data.closeReason, 'Hired someone');
      assert.ok(result.body.data.closedAt);

      result = await call('PATCH', `/${created._id}/close`, { as: 'employerA', body: {} });
      assert.equal(result.status, 409);
      assert.equal(result.body.error.code, 'CONFLICT');
    });

    it('closes without a body and returns 404 for a missing requirement', async () => {
      const created = await createAs('employerA');
      let result = await call('PATCH', `/${created._id}/close`, { as: 'employerA' });
      assert.equal(result.status, 200);

      result = await call('PATCH', `/${new mongoose.Types.ObjectId()}/close`, { as: 'employerA' });
      assert.equal(result.status, 404);
    });
  });
});
