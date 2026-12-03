import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, it } from 'node:test';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import Hiring from '../src/modules/hirings/hiring.model.js';
import Payment from '../src/modules/payments/payment.model.js';
import { createPaymentService } from '../src/modules/payments/payment.service.js';
import User from '../src/modules/users/user.model.js';
import WorkerProfile from '../src/modules/workers/worker.model.js';

const dbName = `rs_payments_test_${randomUUID().slice(0, 8)}`;
const testConfig = {
  razorpayKeyId: 'rzp_test_public_key',
  razorpayKeySecret: 'test-secret',
  razorpayWebhookSecret: 'test-webhook-secret',
  advancePaymentPercentage: 20,
};

describe('payments', () => {
  let server;
  let baseUrl;
  let employer;
  let worker;
  let workerProfile;
  let orderCount;
  let paymentStatus;
  let providerPayments;
  let service;

  async function makeHiring(overrides = {}) {
    return Hiring.create({
      employerId: employer._id,
      workerId: workerProfile._id,
      title: 'Kitchen repair',
      compensationAmount: 1500,
      compensationType: 'Fixed',
      startDate: new Date(Date.now() + 86_400_000),
      status: 'Accepted',
      negotiationStatus: 'Accepted',
      agreementFinalized: true,
      finalAgreedAmount: 1500,
      finalCompensationType: 'Fixed',
      finalWorkingHours: '9 AM - 5 PM',
      finalWeeklyOff: 'Sunday',
      finalJobDuration: 'One day',
      ...overrides,
    });
  }

  function sign(value, secret) {
    return createHmac('sha256', secret).update(value).digest('hex');
  }

  function signWebhook(payload) {
    const raw = Buffer.from(JSON.stringify(payload));
    return {
      raw,
      signature: sign(raw, testConfig.razorpayWebhookSecret),
    };
  }

  function createTestPaymentService(config) {
    return createPaymentService({
      config,
      fetchImpl: async (url, options) => {
        assert.match(options.headers.Authorization, /^Basic /);
        if (url.endsWith('/orders')) {
          orderCount += 1;
          const order = JSON.parse(options.body);
          const orderId = `order_test_${orderCount}`;
          const paymentId = `payment_test_${orderCount}`;
          providerPayments.set(paymentId, {
            id: paymentId,
            order_id: orderId,
            amount: order.amount,
            currency: order.currency,
            created_at: 1_767_000_000,
          });
          return new Response(JSON.stringify({
            id: orderId,
            amount: order.amount,
            currency: order.currency,
          }), { status: 200 });
        }
        const paymentId = decodeURIComponent(url.slice(url.lastIndexOf('/') + 1));
        const payment = providerPayments.get(paymentId);
        return new Response(JSON.stringify(payment
          ? { ...payment, status: paymentStatus }
          : null), { status: payment ? 200 : 404 });
      },
    });
  }

  before(async () => {
    await mongoose.connect(env.mongoUri, { dbName, serverSelectionTimeoutMS: 5000 });
    await Promise.all([Hiring, Payment, User, WorkerProfile].map((model) => model.init()));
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
    await Promise.all([Hiring, Payment, User, WorkerProfile].map((model) => model.deleteMany({})));
    employer = await User.create({
      name: 'Payment Employer',
      email: `employer-${randomUUID()}@example.com`,
      passwordHash: 'not-used-in-these-tests',
      capabilities: ['employer'],
    });
    worker = await User.create({
      name: 'Payment Worker',
      email: `worker-${randomUUID()}@example.com`,
      passwordHash: 'not-used-in-these-tests',
      capabilities: ['worker'],
    });
    workerProfile = await WorkerProfile.create({
      userId: worker._id,
      occupation: 'Plumber',
      skills: ['Repair'],
      experienceYears: 2,
      location: { coordinates: [77.33, 28.57], area: 'Sector 21', city: 'Noida' },
    });
    orderCount = 0;
    paymentStatus = 'captured';
    providerPayments = new Map();
    service = createTestPaymentService(testConfig);
  });

  it('creates an amount from finalized terms, verifies it, and prevents duplicate success', async () => {
    const hiring = await makeHiring();
    await assert.rejects(
      service.createAdvanceOrder(worker._id, hiring._id),
      (error) => error.statusCode === 403,
    );

    const created = await service.createAdvanceOrder(employer._id, hiring._id);
    assert.equal(created.order.amount, 30_000);
    assert.equal(created.order.currency, 'INR');
    assert.equal(created.keyId, testConfig.razorpayKeyId);
    assert.equal(Object.hasOwn(created, 'razorpayKeySecret'), false);

    const repeated = await service.createAdvanceOrder(employer._id, hiring._id);
    assert.equal(repeated.order.id, created.order.id);
    assert.equal(orderCount, 1);
    const pendingView = await service.getHiringPayments(employer._id, hiring._id);
    assert.equal(pendingView.canPay, true);

    const signature = sign(
      `${created.order.id}|payment_test_1`,
      testConfig.razorpayKeySecret,
    );
    await assert.rejects(
      service.verifyPayment(employer._id, {
        paymentRecordId: created.payment.id,
        razorpayOrderId: created.order.id,
        razorpayPaymentId: 'payment_test_1',
        razorpaySignature: '0'.repeat(64),
      }),
      (error) => error.statusCode === 400,
    );

    const verified = await service.verifyPayment(employer._id, {
      paymentRecordId: created.payment.id,
      razorpayOrderId: created.order.id,
      razorpayPaymentId: 'payment_test_1',
      razorpaySignature: signature,
    });
    assert.equal(verified.status, 'SUCCESS');
    assert.equal((await Payment.findById(created.payment.id)).amount, 30_000);
    await assert.rejects(
      service.createAdvanceOrder(employer._id, hiring._id),
      (error) => error.statusCode === 409,
    );

    await Hiring.updateOne({ _id: hiring._id }, { $set: { status: 'Completed' } });
    const workerView = await service.getHiringPayments(worker._id, hiring._id);
    assert.equal(workerView.finalized, true);
    assert.equal(workerView.canPay, false);
    assert.equal(workerView.payments[0].status, 'SUCCESS');
    assert.equal(workerView.payments[0].amount, 30_000);
    assert.equal('razorpayPaymentId' in workerView.payments[0], false);
    const employerHistory = await service.getMyPayments(employer._id);
    assert.equal(employerHistory[0].hiringTitle, 'Kitchen repair');
    assert.equal(employerHistory[0].status, 'SUCCESS');
    await assert.rejects(
      service.getHiringPayments(new mongoose.Types.ObjectId(), hiring._id),
      (error) => error.statusCode === 403,
    );
  });

  it('rejects payments until terms are finalized and while hiring is cancelled', async () => {
    const unfinished = await makeHiring({
      agreementFinalized: false,
      negotiationStatus: 'Pending',
      status: 'Pending',
    });
    const cancelled = await makeHiring({ status: 'Cancelled' });

    await assert.rejects(
      service.createAdvanceOrder(employer._id, unfinished._id),
      (error) => error.statusCode === 409,
    );
    await assert.rejects(
      service.createAdvanceOrder(employer._id, cancelled._id),
      (error) => error.statusCode === 409,
    );
  });

  it('creates and verifies the remaining balance only after employer confirmation', async () => {
    const hiring = await makeHiring();
    const advance = await service.createAdvanceOrder(employer._id, hiring._id);
    const advanceSignature = sign(
      `${advance.order.id}|payment_test_1`,
      testConfig.razorpayKeySecret,
    );
    await service.verifyPayment(employer._id, {
      paymentRecordId: advance.payment.id,
      razorpayOrderId: advance.order.id,
      razorpayPaymentId: 'payment_test_1',
      razorpaySignature: advanceSignature,
    });

    await Hiring.updateOne(
      { _id: hiring._id },
      { $set: { status: 'Active', serviceStatus: 'AWAITING_EMPLOYER_CONFIRMATION' } },
    );
    await assert.rejects(
      service.createFinalOrder(employer._id, hiring._id),
      (error) => error.statusCode === 409,
    );
    await Hiring.updateOne(
      { _id: hiring._id },
      { $set: { serviceStatus: 'DISPUTED' } },
    );
    await assert.rejects(
      service.createFinalOrder(employer._id, hiring._id),
      (error) => error.statusCode === 409,
    );

    await Hiring.updateOne(
      { _id: hiring._id },
      { $set: { status: 'Completed', serviceStatus: 'EMPLOYER_CONFIRMED' } },
    );
    await assert.rejects(
      service.createFinalOrder(worker._id, hiring._id),
      (error) => error.statusCode === 403,
    );

    const finalOrder = await service.createFinalOrder(employer._id, hiring._id);
    assert.equal(finalOrder.order.amount, 120_000);
    assert.equal(finalOrder.payment.paymentType, 'FINAL');
    let summary = await service.getHiringPayments(employer._id, hiring._id);
    assert.equal(summary.canPayFinal, true);
    assert.equal(summary.advancePaymentStatus, 'PAID');
    assert.equal(summary.paymentStatus, 'PARTIALLY_PAID');
    assert.equal(summary.totalPaidAmount, 30_000);

    const finalSignature = sign(
      `${finalOrder.order.id}|payment_test_2`,
      testConfig.razorpayKeySecret,
    );
    paymentStatus = 'failed';
    const failed = await service.verifyPayment(employer._id, {
      paymentRecordId: finalOrder.payment.id,
      razorpayOrderId: finalOrder.order.id,
      razorpayPaymentId: 'payment_test_2',
      razorpaySignature: finalSignature,
    });
    assert.equal(failed.status, 'FAILED');
    summary = await service.getHiringPayments(employer._id, hiring._id);
    assert.equal(summary.paymentStatus, 'PARTIALLY_PAID');
    assert.equal(summary.canPayFinal, true);

    const retry = await service.createFinalOrder(employer._id, hiring._id);
    assert.equal(retry.order.id, finalOrder.order.id);
    assert.equal(orderCount, 2);
    paymentStatus = 'captured';
    const verified = await service.verifyPayment(employer._id, {
      paymentRecordId: retry.payment.id,
      razorpayOrderId: retry.order.id,
      razorpayPaymentId: 'payment_test_2',
      razorpaySignature: finalSignature,
    });
    assert.equal(verified.status, 'SUCCESS');

    summary = await service.getHiringPayments(employer._id, hiring._id);
    assert.equal(summary.finalPaymentStatus, 'PAID');
    assert.equal(summary.paymentStatus, 'FULLY_PAID');
    assert.equal(summary.totalPaidAmount, 150_000);
    assert.equal(summary.canPayFinal, false);
    await assert.rejects(
      service.createFinalOrder(employer._id, hiring._id),
      (error) => error.statusCode === 409,
    );
  });

  it('verifies signed webhook events and reuses failed orders for retry', async () => {
    const hiring = await makeHiring();
    const created = await service.createAdvanceOrder(employer._id, hiring._id);
    const capturedEvent = {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'payment_test_1',
            order_id: created.order.id,
            amount: 30_000,
            currency: 'INR',
            status: 'captured',
            created_at: 1_767_000_000,
          },
        },
      },
    };
    const captured = signWebhook(capturedEvent);
    await assert.rejects(
      service.handleWebhook(captured.raw, '0'.repeat(64)),
      (error) => error.statusCode === 400,
    );
    assert.deepEqual(
      await service.handleWebhook(captured.raw, captured.signature),
      { received: true, processed: true },
    );
    assert.equal((await Payment.findById(created.payment.id)).status, 'SUCCESS');
    const refunded = signWebhook({
      event: 'refund.processed',
      payload: {
        refund: {
          entity: {
            payment_id: 'payment_test_1',
            amount: 30_000,
            status: 'processed',
          },
        },
      },
    });
    await service.handleWebhook(refunded.raw, refunded.signature);
    assert.equal((await Payment.findById(created.payment.id)).status, 'REFUNDED');

    await Payment.deleteMany({});
    const retryHiring = await makeHiring();
    const failedOrder = await service.createAdvanceOrder(employer._id, retryHiring._id);
    const failedEvent = signWebhook({
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            id: 'payment_failed_1',
            order_id: failedOrder.order.id,
            status: 'failed',
          },
        },
      },
    });
    await service.handleWebhook(failedEvent.raw, failedEvent.signature);
    assert.equal((await Payment.findById(failedOrder.payment.id)).status, 'FAILED');
    const retriedOrder = await service.createAdvanceOrder(employer._id, retryHiring._id);
    assert.equal(retriedOrder.order.id, failedOrder.order.id);
    assert.equal(orderCount, 2);
  });

  it('disables webhook processing without a webhook secret and still verifies checkout payments', async () => {
    const hiring = await makeHiring();
    const serviceWithoutWebhookSecret = createTestPaymentService({
      ...testConfig,
      razorpayWebhookSecret: null,
    });
    const created = await serviceWithoutWebhookSecret.createAdvanceOrder(employer._id, hiring._id);

    assert.deepEqual(
      await serviceWithoutWebhookSecret.handleWebhook(Buffer.from('{'), 'invalid-signature'),
      { received: true, processed: false, disabled: true },
    );
    assert.equal((await Payment.findById(created.payment.id)).status, 'PENDING');

    const signature = sign(
      `${created.order.id}|payment_test_1`,
      testConfig.razorpayKeySecret,
    );
    const verified = await serviceWithoutWebhookSecret.verifyPayment(employer._id, {
      paymentRecordId: created.payment.id,
      razorpayOrderId: created.order.id,
      razorpayPaymentId: 'payment_test_1',
      razorpaySignature: signature,
    });
    assert.equal(verified.status, 'SUCCESS');
  });

  it('requires authentication on payment APIs', async () => {
    const response = await fetch(`${baseUrl}/api/payments/my-payments`);
    assert.equal(response.status, 401);
  });
});
