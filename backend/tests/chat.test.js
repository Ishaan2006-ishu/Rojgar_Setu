import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, it } from 'node:test';
import { createServer } from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { io as createClient } from 'socket.io-client';
import app from '../src/app.js';
import { createSession } from '../src/modules/auth/auth.service.js';
import Session from '../src/modules/auth/session.model.js';
import Application from '../src/modules/applications/application.model.js';
import Conversation from '../src/modules/chat/conversation.model.js';
import Message from '../src/modules/chat/message.model.js';
import { attachChatSocket } from '../src/modules/chat/chat.socket.js';
import Hiring from '../src/modules/hirings/hiring.model.js';
import Invitation from '../src/modules/invitations/invitation.model.js';
import Requirement from '../src/modules/requirements/requirement.model.js';
import User from '../src/modules/users/user.model.js';
import WorkerProfile from '../src/modules/workers/worker.model.js';

const dbName = `rs_chat_test_${randomUUID().slice(0, 8)}`;

describe('private chat API and Socket.IO', () => {
  let server;
  let ioServer;
  let mongoServer;
  let baseUrl;
  let employer;
  let worker;
  let stranger;
  let requirement;
  let application;
  let invitation;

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

  function emitWithAck(socket, event, payload) {
    return new Promise((resolve) => {
      socket.timeout(3000).emit(event, payload, (error, response) => {
        resolve(error ? { success: false, error: { message: error.message } } : response);
      });
    });
  }

  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri(), { dbName });
    server = createServer(app);
    ioServer = attachChatSocket(server);
    await new Promise((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  beforeEach(async () => {
    await Promise.all([
      Session.deleteMany({}),
      User.deleteMany({}),
      WorkerProfile.deleteMany({}),
      Requirement.deleteMany({}),
      Application.deleteMany({}),
      Hiring.deleteMany({}),
      Invitation.deleteMany({}),
      Conversation.deleteMany({}),
      Message.deleteMany({}),
    ]);

    employer = await makeUser('chat-employer', ['employer']);
    worker = await makeUser('chat-worker', ['worker']);
    stranger = await makeUser('chat-stranger', ['worker']);
    const profile = await WorkerProfile.create({
      userId: worker.user._id,
      occupation: 'Carpenter',
      skills: ['Woodwork'],
      location: { coordinates: [77.33, 28.57], area: 'Sector 21', city: 'Noida' },
    });
    requirement = await Requirement.create({
      employer: employer.user._id,
      title: 'Repair wooden door',
      occupation: 'Carpenter',
      workType: 'on_demand',
      workLocation: { area: 'Sector 21', city: 'Noida' },
      schedule: { startAt: new Date(Date.now() + 86_400_000) },
      vacanciesTotal: 1,
      pricing: { method: 'fixed', amount: 800 },
    });
    application = await Application.create({
      requirement: requirement._id,
      worker: profile._id,
      status: 'accepted',
    });
    invitation = await Invitation.create({
      requirement: requirement._id,
      employer: employer.user._id,
      workerProfile: profile._id,
      status: 'accepted',
      active: true,
    });
  });

  after(async () => {
    if (ioServer) await new Promise((resolve) => ioServer.close(resolve));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  it('creates one eligible private conversation and denies unrelated users', async () => {
    const body = { contextType: 'application', contextId: String(application._id) };
    const unauthorized = await call('POST', '/chat/conversations', { body });
    assert.equal(unauthorized.status, 401);

    const created = await call('POST', '/chat/conversations', { as: employer, body });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal(created.body.data.employerId.name, 'chat-employer');
    assert.equal(created.body.data.workerId.name, 'chat-worker');

    const duplicate = await call('POST', '/chat/conversations', { as: worker, body });
    assert.equal(duplicate.status, 201);
    assert.equal(duplicate.body.data._id, created.body.data._id);

    const denied = await call(
      'GET',
      `/chat/conversations/${created.body.data._id}/messages`,
      { as: stranger },
    );
    assert.equal(denied.status, 403);

    const listed = await call('GET', '/chat/conversations', { as: worker });
    assert.equal(listed.status, 200);
    assert.equal(listed.body.data.length, 1);
  });

  it('rejects unaccepted application contexts and creates accepted invitation contexts', async () => {
    application.status = 'pending';
    await application.save();
    const pending = await call('POST', '/chat/conversations', {
      as: employer,
      body: { contextType: 'application', contextId: String(application._id) },
    });
    assert.equal(pending.status, 409);
    const unrelated = await call('POST', '/chat/conversations', {
      as: stranger,
      body: { contextType: 'application', contextId: String(application._id) },
    });
    assert.equal(unrelated.status, 403);

    const acceptedInvitation = await call('POST', '/chat/conversations', {
      as: worker,
      body: { contextType: 'invitation', contextId: String(invitation._id) },
    });
    assert.equal(acceptedInvitation.status, 201, JSON.stringify(acceptedInvitation.body));

    const hiring = await Hiring.create({
      employerId: employer.user._id,
      workerId: (await WorkerProfile.findOne({ userId: worker.user._id }))._id,
      jobId: requirement._id,
      invitationId: invitation._id,
      title: 'Carpentry offer',
      compensationAmount: 800,
      compensationType: 'Daily',
      startDate: new Date(Date.now() + 86_400_000),
      status: 'Pending',
    });
    const hiringConversation = await call('POST', '/chat/conversations', {
      as: employer,
      body: { contextType: 'hiring', contextId: String(hiring._id) },
    });
    assert.equal(hiringConversation.status, 201, JSON.stringify(hiringConversation.body));
    assert.equal(hiringConversation.body.data._id, acceptedInvitation.body.data._id);
  });

  it('authenticates sockets, persists messages, broadcasts to members, and validates text', async () => {
    const created = await call('POST', '/chat/conversations', {
      as: employer,
      body: { contextType: 'application', contextId: String(application._id) },
    });
    const conversationId = created.body.data._id;

    const employerSocket = createClient(baseUrl, {
      auth: { token: employer.token },
      transports: ['websocket'],
    });
    const workerSocket = createClient(baseUrl, {
      auth: { token: worker.token },
      transports: ['websocket'],
    });
    const strangerSocket = createClient(baseUrl, {
      auth: { token: stranger.token },
      transports: ['websocket'],
    });
    const unauthenticatedSocket = createClient(baseUrl, {
      auth: { token: 'invalid-token' },
      reconnection: false,
      transports: ['websocket'],
    });
    try {
      await Promise.all([
        new Promise((resolve, reject) => {
          employerSocket.once('connect', resolve);
          employerSocket.once('connect_error', reject);
        }),
        new Promise((resolve, reject) => {
          workerSocket.once('connect', resolve);
          workerSocket.once('connect_error', reject);
        }),
        new Promise((resolve, reject) => {
          strangerSocket.once('connect', resolve);
          strangerSocket.once('connect_error', reject);
        }),
        new Promise((resolve, reject) => {
          unauthenticatedSocket.once('connect', () => reject(new Error('Invalid token connected')));
          unauthenticatedSocket.once('connect_error', resolve);
        }),
      ]);
      assert.equal(
        (await emitWithAck(employerSocket, 'conversation:join', { conversationId })).success,
        true,
      );
      assert.equal(
        (await emitWithAck(workerSocket, 'conversation:join', { conversationId })).success,
        true,
      );
      const strangerJoin = await emitWithAck(
        strangerSocket,
        'conversation:join',
        { conversationId },
      );
      assert.equal(strangerJoin.success, false);

      const received = new Promise((resolve) => workerSocket.once('message:new', resolve));
      const sent = await emitWithAck(employerSocket, 'message:send', {
        conversationId,
        content: '  Hello\u0000 worker  ',
      });
      assert.equal(sent.success, true, JSON.stringify(sent));
      assert.equal(sent.data.content, 'Hello worker');
      const broadcast = await received;
      assert.equal(broadcast._id, sent.data._id);

      const invalid = await emitWithAck(employerSocket, 'message:send', {
        conversationId,
        content: '   ',
      });
      assert.equal(invalid.success, false);
      const tooLong = await emitWithAck(employerSocket, 'message:send', {
        conversationId,
        content: 'x'.repeat(4001),
      });
      assert.equal(tooLong.success, false);
      assert.equal(await Message.countDocuments({ conversationId }), 1);
      assert.equal((await Conversation.findById(conversationId)).lastMessage, 'Hello worker');
      const history = await call(
        'GET',
        `/chat/conversations/${conversationId}/messages`,
        { as: worker },
      );
      assert.equal(history.status, 200);
      assert.equal(history.body.data.length, 1);
      assert.equal(history.body.data[0].content, 'Hello worker');
      assert.equal(history.body.data[0].senderId.name, 'chat-employer');
    } finally {
      employerSocket.disconnect();
      workerSocket.disconnect();
      strangerSocket.disconnect();
      unauthenticatedSocket.disconnect();
    }
  });
});
