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
import Conversation from '../src/modules/conversations/conversation.model.js';
import Message from '../src/modules/conversations/message.model.js';
import NegotiationOffer from '../src/modules/negotiations/negotiation-offer.model.js';
import Requirement from '../src/modules/requirements/requirement.model.js';
import User from '../src/modules/users/user.model.js';
import WorkerProfile from '../src/modules/workers/worker.model.js';

const dbName = `rs_conversations_test_${randomUUID().slice(0, 8)}`;

describe('private conversations API', () => {
  let server;
  let baseUrl;
  let employer;
  let worker;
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

  async function createApplication(status = 'pending') {
    const requirement = await Requirement.create({
      employer: employer.user._id,
      title: 'Garden maintenance',
      description: 'Maintain the community garden.',
      occupation: 'Gardener',
      workType: 'part_time',
      workLocation: { area: 'Sector 21', city: 'Noida' },
      schedule: { startAt: new Date(Date.now() + 86_400_000) },
      vacanciesTotal: 2,
      pricing: { method: 'fixed', amount: 800 },
    });
    const application = await Application.create({
      requirement: requirement._id,
      worker: worker.profile._id,
      status,
    });
    return { requirement, application };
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

  function assertError(result, status, code) {
    assert.equal(result.status, status, JSON.stringify(result.body));
    assert.equal(result.body.success, false);
    assert.equal(typeof result.body.error.message, 'string');
    if (code) assert.equal(result.body.error.code, code);
  }

  before(async () => {
    await mongoose.connect(env.mongoUri, { dbName, serverSelectionTimeoutMS: 10000 });
    await Promise.all(
      [
        Application,
        Conversation,
        Hiring,
        Message,
        NegotiationOffer,
        Requirement,
        Session,
        User,
        WorkerProfile,
      ].map((model) => model.init()),
    );
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  beforeEach(async () => {
    await Promise.all(
      [
        Message,
        Conversation,
        NegotiationOffer,
        Hiring,
        Application,
        Requirement,
        WorkerProfile,
        User,
        Session,
      ].map((model) => model.deleteMany({})),
    );
    employer = await makeUser('chat-employer', ['employer']);
    worker = await makeUser('chat-worker', ['worker']);
    stranger = await makeUser('chat-outsider', ['worker']);
    worker.profile = await WorkerProfile.create({
      userId: worker.user._id,
      occupation: 'Gardener',
      skills: ['Plant care'],
      experienceYears: 2,
      location: { coordinates: [77.33, 28.57], area: 'Sector 21', city: 'Noida' },
    });
  });

  it('creates one private chat after application acceptance and protects its messages', async () => {
    const { application } = await createApplication();
    assertError(await call('GET', '/conversations'), 401);
    assertError(
      await call('POST', `/conversations/applications/${application._id}/open`, {
        as: stranger,
        body: {},
      }),
      403,
      'FORBIDDEN',
    );
    assertError(
      await call('POST', `/conversations/applications/${application._id}/open`, {
        as: worker,
        body: {},
      }),
      409,
      'CONFLICT',
    );

    const accepted = await call('PATCH', `/applications/${application._id}/status`, {
      as: employer,
      body: { status: 'accepted' },
    });
    assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
    const conversation = await Conversation.findOne({ applicationId: application._id });
    assert.ok(conversation);

    const employerList = await call('GET', '/conversations', { as: employer });
    const workerList = await call('GET', '/conversations', { as: worker });
    assert.equal(employerList.status, 200);
    assert.equal(workerList.status, 200);
    assert.equal(employerList.body.data[0]._id, conversation._id.toString());
    assert.equal(workerList.body.data[0]._id, conversation._id.toString());

    const duplicateOpen = await call(
      'POST',
      `/conversations/applications/${application._id}/open`,
      { as: worker, body: {} },
    );
    assert.equal(duplicateOpen.status, 200);
    assert.equal(duplicateOpen.body.data._id, conversation._id.toString());
    assert.equal(await Conversation.countDocuments({ applicationId: application._id }), 1);
    const parallelOpens = await Promise.all([
      call('POST', `/conversations/applications/${application._id}/open`, {
        as: employer,
        body: {},
      }),
      call('POST', `/conversations/applications/${application._id}/open`, {
        as: worker,
        body: {},
      }),
    ]);
    assert.deepEqual(
      parallelOpens.map((result) => result.body.data._id),
      [conversation._id.toString(), conversation._id.toString()],
    );

    assertError(
      await call('GET', `/conversations/${conversation._id}/messages`, { as: stranger }),
      403,
      'FORBIDDEN',
    );
    assertError(
      await call('POST', `/conversations/${conversation._id}/messages`, {
        as: stranger,
        body: { content: 'Private message' },
      }),
      403,
      'FORBIDDEN',
    );
    assertError(
      await call('POST', `/conversations/${conversation._id}/messages`, {
        as: worker,
        body: { content: '  ', senderId: String(stranger.user._id) },
      }),
      400,
      'VALIDATION_ERROR',
    );
    assertError(
      await call('POST', `/conversations/${conversation._id}/messages`, {
        as: worker,
        body: { content: '  ' },
      }),
      400,
      'VALIDATION_ERROR',
    );

    const sent = await call('POST', `/conversations/${conversation._id}/messages`, {
      as: worker,
      body: { content: 'Hello, I am available this week.' },
    });
    assert.equal(sent.status, 201, JSON.stringify(sent.body));
    assert.equal(sent.body.data.senderId._id, worker.user._id.toString());

    const messages = await call('GET', `/conversations/${conversation._id}/messages`, {
      as: employer,
    });
    assert.deepEqual(
      messages.body.data.items.map((item) => item.content),
      ['Hello, I am available this week.'],
    );
    const refreshedList = await call('GET', '/conversations', { as: employer });
    assert.equal(refreshedList.body.data[0].lastMessagePreview, 'Hello, I am available this week.');
  });

  it('reuses the application conversation after a hiring negotiation is accepted', async () => {
    const { application } = await createApplication();
    const acceptedApplication = await call('PATCH', `/applications/${application._id}/status`, {
      as: employer,
      body: { status: 'accepted' },
    });
    assert.equal(acceptedApplication.status, 200, JSON.stringify(acceptedApplication.body));
    const applicationConversation = await Conversation.findOne({ applicationId: application._id });

    const hiring = await call('POST', '/hirings', {
      as: employer,
      body: {
        title: 'Garden maintenance',
        workerId: String(worker.profile._id),
        applicationId: String(application._id),
        compensationAmount: 800,
        compensationType: 'Daily',
        workDuration: '2 weeks',
        workingHours: '9 AM - 5 PM',
        weeklyOff: 'Sunday',
        startDate: new Date(Date.now() + 86_400_000).toISOString(),
      },
    });
    assert.equal(hiring.status, 201, JSON.stringify(hiring.body));
    const storedHiring = await Hiring.findById(hiring.body.data._id).lean();
    assert.equal(storedHiring.conversationId.toString(), applicationConversation._id.toString());

    const history = await call(
      'GET',
      `/negotiations/${hiring.body.data._id}/history`,
      { as: worker },
    );
    assert.equal(
      history.body.data.offers[0].conversationId,
      applicationConversation._id.toString(),
    );
    const acceptedOffer = await call(
      'PATCH',
      `/negotiations/offers/${history.body.data.offers[0]._id}/respond`,
      { as: worker, body: { decision: 'Accept' } },
    );
    assert.equal(acceptedOffer.status, 200, JSON.stringify(acceptedOffer.body));

    const linkedConversation = await Conversation.findById(applicationConversation._id).lean();
    assert.equal(linkedConversation.hiringId.toString(), hiring.body.data._id);
    const byHiring = await call(
      'POST',
      `/conversations/hirings/${hiring.body.data._id}/open`,
      { as: employer, body: {} },
    );
    const byApplication = await call(
      'POST',
      `/conversations/applications/${application._id}/open`,
      { as: worker, body: {} },
    );
    assert.equal(byHiring.body.data._id, applicationConversation._id.toString());
    assert.equal(byApplication.body.data._id, applicationConversation._id.toString());
    assert.equal(await Conversation.countDocuments({}), 1);
  });
});
