import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../../config/env.js';
import {
  conflictError,
  forbiddenError,
  notFoundError,
  validationError,
} from '../requirements/requirement.errors.js';
import Hiring from '../hirings/hiring.model.js';
import WorkerProfile from '../workers/worker.model.js';
import Payment from './payment.model.js';

const ACTIVE_PAYMENT_STATUSES = ['CREATED', 'PENDING'];
const VERIFIABLE_PAYMENT_STATUSES = [...ACTIVE_PAYMENT_STATUSES, 'FAILED'];
const ELIGIBLE_HIRING_STATUSES = ['Accepted', 'Active'];

function paymentError(statusCode, code, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
}

function safeEqualHex(expected, provided) {
  if (typeof provided !== 'string' || !/^[a-f\d]{64}$/i.test(provided)) return false;
  const expectedBuffer = Buffer.from(expected, 'hex');
  const providedBuffer = Buffer.from(provided, 'hex');
  return expectedBuffer.length === providedBuffer.length
    && timingSafeEqual(expectedBuffer, providedBuffer);
}

function presentPayment(payment, hiringTitle) {
  return {
    id: String(payment._id),
    hiringId: String(payment.hiringId?._id ?? payment.hiringId),
    ...(hiringTitle && { hiringTitle }),
    amount: payment.amount,
    currency: payment.currency,
    paymentType: payment.paymentType,
    status: payment.status,
    paidAt: payment.paidAt ?? null,
    createdAt: payment.createdAt,
  };
}

function requireAdvancePercentage(config) {
  const percentage = config.advancePaymentPercentage;
  if (!Number.isFinite(percentage) || percentage <= 0 || percentage > 100) {
    throw paymentError(
      503,
      'PAYMENT_NOT_CONFIGURED',
      'Advance payment percentage is not configured',
    );
  }
  return percentage;
}

function requireRazorpayCredentials(config) {
  if (!config.razorpayKeyId || !config.razorpayKeySecret) {
    throw paymentError(503, 'PAYMENT_NOT_CONFIGURED', 'Razorpay is not configured');
  }
}

function hasFinalizedAgreement(hiring) {
  return Boolean(
    hiring.agreementFinalized
    && hiring.negotiationStatus === 'Accepted'
    && Number.isFinite(hiring.finalAgreedAmount)
    && hiring.finalAgreedAmount > 0,
  );
}

function calculateAmountPaise(finalAgreedAmount, percentage) {
  const amount = Math.round(finalAgreedAmount * percentage);
  if (!Number.isSafeInteger(amount) || amount < 1) {
    throw validationError([{
      field: 'finalAgreedAmount',
      message: 'The finalized amount is too small to calculate an advance payment',
    }]);
  }
  return amount;
}

export function createPaymentService({
  config = env,
  fetchImpl = globalThis.fetch,
  clock = () => new Date(),
} = {}) {
  function razorpayAuthorization() {
    requireRazorpayCredentials(config);
    const credentials = Buffer
      .from(`${config.razorpayKeyId}:${config.razorpayKeySecret}`)
      .toString('base64');
    return `Basic ${credentials}`;
  }

  async function razorpayRequest(path, { method = 'GET', body } = {}) {
    let response;
    try {
      response = await fetchImpl(`https://api.razorpay.com/v1${path}`, {
        method,
        headers: {
          Authorization: razorpayAuthorization(),
          'Content-Type': 'application/json',
        },
        ...(body && { body: JSON.stringify(body) }),
      });
    } catch {
      throw paymentError(502, 'PAYMENT_PROVIDER_ERROR', 'Could not reach Razorpay');
    }

    let data;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (!response.ok) {
      throw paymentError(502, 'PAYMENT_PROVIDER_ERROR', 'Razorpay request failed');
    }
    return data;
  }

  async function loadEligibleHiring(hiringId, userId) {
    const hiring = await Hiring.findById(hiringId);
    if (!hiring) throw notFoundError('Hiring not found');
    if (String(hiring.employerId) !== String(userId)) {
      throw forbiddenError('Only the hiring employer can initiate an advance payment');
    }
    if (
      !hasFinalizedAgreement(hiring)
      || !ELIGIBLE_HIRING_STATUSES.includes(hiring.status)
    ) {
      throw conflictError('Payment is available only for an accepted, finalized hiring');
    }
    return hiring;
  }

  async function findCurrentAdvance(hiringId) {
    return Payment.findOne({
      hiringId,
      paymentType: 'ADVANCE',
      status: { $in: [...VERIFIABLE_PAYMENT_STATUSES, 'SUCCESS'] },
    });
  }

  function orderResponse(payment, keyId) {
    return {
      payment: presentPayment(payment),
      keyId,
      order: {
        id: payment.razorpayOrderId,
        amount: payment.amount,
        currency: payment.currency,
      },
    };
  }

  async function createAdvanceOrder(userId, hiringId) {
    const percentage = requireAdvancePercentage(config);
    requireRazorpayCredentials(config);
    const hiring = await loadEligibleHiring(hiringId, userId);
    const amount = calculateAmountPaise(hiring.finalAgreedAmount, percentage);
    const existing = await findCurrentAdvance(hiring._id);
    if (existing?.status === 'SUCCESS') {
      throw conflictError('An advance payment has already succeeded for this hiring');
    }
    if (existing) {
      if (existing.razorpayOrderId) {
        if (existing.status === 'FAILED') {
          existing.status = 'PENDING';
          existing.failureReason = '';
          await existing.save();
        }
        return orderResponse(existing, config.razorpayKeyId);
      }
      if (existing.status === 'FAILED') {
        await Payment.deleteOne({ _id: existing._id, status: 'FAILED' });
      } else {
        throw conflictError('An advance order is already being created; try again shortly');
      }
    }

    let payment;
    try {
      payment = await Payment.create({
        hiringId: hiring._id,
        employerId: hiring.employerId,
        workerId: hiring.workerId,
        amount,
        currency: 'INR',
        paymentType: 'ADVANCE',
        status: 'CREATED',
        advancePercentage: percentage,
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      const current = await findCurrentAdvance(hiring._id);
      if (current?.status === 'SUCCESS') {
        throw conflictError('An advance payment has already succeeded for this hiring');
      }
      if (current?.razorpayOrderId) {
        if (current.status === 'FAILED') {
          current.status = 'PENDING';
          current.failureReason = '';
          await current.save();
        }
        return orderResponse(current, config.razorpayKeyId);
      }
      throw conflictError('An advance order is already being created; try again shortly');
    }

    try {
      const order = await razorpayRequest('/orders', {
        method: 'POST',
        body: {
          amount,
          currency: 'INR',
          receipt: String(payment._id),
          notes: {
            paymentRecordId: String(payment._id),
            hiringId: String(hiring._id),
          },
        },
      });
      if (
        typeof order?.id !== 'string'
        || order.amount !== amount
        || order.currency !== 'INR'
      ) {
        throw paymentError(502, 'PAYMENT_PROVIDER_ERROR', 'Razorpay returned an invalid order');
      }
      payment.razorpayOrderId = order.id;
      payment.status = 'PENDING';
      await payment.save();
      return orderResponse(payment, config.razorpayKeyId);
    } catch (error) {
      await Payment.updateOne(
        { _id: payment._id, status: 'CREATED' },
        { $set: { status: 'FAILED', failureReason: 'Razorpay order creation failed' } },
      );
      throw error;
    }
  }

  async function markSuccessfulPayment(payment, razorpayPaymentId, createdAt) {
    const paidAt = Number.isFinite(createdAt) ? new Date(createdAt * 1000) : clock();
    try {
      const updated = await Payment.findOneAndUpdate(
        { _id: payment._id, status: { $in: VERIFIABLE_PAYMENT_STATUSES } },
        {
          $set: {
            status: 'SUCCESS',
            razorpayPaymentId,
            paidAt,
            failureReason: '',
          },
        },
        { new: true, runValidators: true },
      );
      if (updated) return updated;
    } catch (error) {
      if (error.code !== 11000) throw error;
      throw conflictError('Another advance payment already succeeded for this hiring');
    }

    const latest = await Payment.findById(payment._id);
    if (
      latest
      && ['SUCCESS', 'REFUNDED'].includes(latest.status)
      && latest.razorpayPaymentId === razorpayPaymentId
    ) {
      return latest;
    }
    throw conflictError('Payment status changed while it was being verified');
  }

  async function verifyPayment(userId, {
    paymentRecordId,
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
  }) {
    requireRazorpayCredentials(config);
    const payment = await Payment.findById(paymentRecordId);
    if (!payment) throw notFoundError('Payment record not found');
    if (String(payment.employerId) !== String(userId)) {
      throw forbiddenError('Only the hiring employer can verify this payment');
    }
    if (payment.razorpayOrderId !== razorpayOrderId) {
      throw validationError([{
        field: 'razorpay_order_id',
        message: 'Order does not match payment record',
      }]);
    }

    const expectedSignature = createHmac('sha256', config.razorpayKeySecret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');
    if (!safeEqualHex(expectedSignature, razorpaySignature)) {
      throw validationError([{
        field: 'razorpay_signature',
        message: 'Razorpay signature is invalid',
      }]);
    }
    if (payment.status === 'SUCCESS' || payment.status === 'REFUNDED') {
      if (payment.razorpayPaymentId !== razorpayPaymentId) {
        throw conflictError('Payment record was already processed with a different payment');
      }
      return presentPayment(payment);
    }
    if (!VERIFIABLE_PAYMENT_STATUSES.includes(payment.status)) {
      throw conflictError('This payment can no longer be verified');
    }

    const remotePayment = await razorpayRequest(
      `/payments/${encodeURIComponent(razorpayPaymentId)}`,
    );
    if (
      remotePayment?.order_id !== razorpayOrderId
      || remotePayment.amount !== payment.amount
      || remotePayment.currency !== payment.currency
    ) {
      throw validationError([{
        field: 'razorpay_payment_id',
        message: 'Payment details do not match the order',
      }]);
    }

    if (remotePayment.status === 'failed') {
      const failed = await Payment.findOneAndUpdate(
        { _id: payment._id, status: { $in: VERIFIABLE_PAYMENT_STATUSES } },
        {
          $set: {
            status: 'FAILED',
            razorpayPaymentId,
            failureReason: 'Razorpay reported a failed payment',
          },
        },
        { new: true },
      );
      return presentPayment(failed ?? await Payment.findById(payment._id));
    }

    if (remotePayment.status !== 'captured') {
      await Payment.updateOne(
        { _id: payment._id, status: { $in: VERIFIABLE_PAYMENT_STATUSES } },
        { $set: { razorpayPaymentId } },
      );
      return presentPayment(await Payment.findById(payment._id));
    }

    return presentPayment(await markSuccessfulPayment(
      payment,
      razorpayPaymentId,
      remotePayment.created_at,
    ));
  }

  async function getHiringPayments(userId, hiringId) {
    const hiring = await Hiring.findById(hiringId).select(
      'employerId workerId title status negotiationStatus agreementFinalized finalAgreedAmount finalCompensationType',
    );
    if (!hiring) throw notFoundError('Hiring not found');

    const isEmployer = String(hiring.employerId) === String(userId);
    let isWorker = false;
    if (!isEmployer) {
      const worker = await WorkerProfile.findOne({ userId }).select('_id');
      isWorker = String(worker?._id) === String(hiring.workerId);
    }
    if (!isEmployer && !isWorker) {
      throw forbiddenError('Only the hiring participants can view payment information');
    }

    const finalized = hasFinalizedAgreement(hiring);
    const percentage = Number.isFinite(config.advancePaymentPercentage)
      ? config.advancePaymentPercentage
      : null;
    const advanceAmount = finalized && percentage
      ? calculateAmountPaise(hiring.finalAgreedAmount, percentage)
      : null;
    const payments = await Payment.find({ hiringId: hiring._id })
      .sort({ createdAt: -1, _id: -1 })
      .lean();

    return {
      hiringId: String(hiring._id),
      title: hiring.title,
      status: hiring.status,
      finalized,
      finalAgreedAmount: finalized ? hiring.finalAgreedAmount : null,
      finalCompensationType: finalized ? hiring.finalCompensationType : null,
      advancePercentage: finalized ? percentage : null,
      advanceAmount,
      remainingAmount: finalized && advanceAmount !== null
        ? Math.max(0, Math.round(hiring.finalAgreedAmount * 100) - advanceAmount)
        : null,
      canPay: Boolean(
        isEmployer
        && finalized
        && ELIGIBLE_HIRING_STATUSES.includes(hiring.status)
        && advanceAmount !== null
        && config.razorpayKeyId
        && config.razorpayKeySecret
        && !payments.some((payment) => payment.status === 'SUCCESS' && payment.paymentType === 'ADVANCE'),
      ),
      payments: payments.map((payment) => presentPayment(payment)),
    };
  }

  async function getMyPayments(userId) {
    const worker = await WorkerProfile.findOne({ userId }).select('_id');
    const filter = {
      $or: [
        { employerId: userId },
        ...(worker ? [{ workerId: worker._id }] : []),
      ],
    };
    const payments = await Payment.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .limit(100)
      .populate({ path: 'hiringId', select: 'title' })
      .lean();
    return payments.map((payment) => presentPayment(payment, payment.hiringId?.title));
  }

  function verifyWebhookSignature(rawBody, signature) {
    if (!config.razorpayWebhookSecret) {
      throw paymentError(503, 'PAYMENT_NOT_CONFIGURED', 'Razorpay webhook is not configured');
    }
    if (!Buffer.isBuffer(rawBody) || typeof signature !== 'string') return false;
    const expected = createHmac('sha256', config.razorpayWebhookSecret)
      .update(rawBody)
      .digest('hex');
    return safeEqualHex(expected, signature);
  }

  async function handleWebhook(rawBody, signature) {
    if (!config.razorpayWebhookSecret) {
      return { received: true, processed: false, disabled: true };
    }

    if (!verifyWebhookSignature(rawBody, signature)) {
      throw paymentError(400, 'INVALID_WEBHOOK_SIGNATURE', 'Razorpay webhook signature is invalid');
    }

    let payload;
    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      throw validationError([{ field: 'payload', message: 'Webhook payload is invalid' }]);
    }
    if (typeof payload.event !== 'string') {
      throw validationError([{ field: 'payload', message: 'Webhook event is missing' }]);
    }

    if (payload.event === 'payment.captured' || payload.event === 'order.paid') {
      const providerPayment = payload.payload?.payment?.entity;
      if (!providerPayment?.order_id || !providerPayment.id) {
        return { received: true, processed: false };
      }
      const payment = await Payment.findOne({ razorpayOrderId: providerPayment.order_id });
      if (!payment) return { received: true, processed: false };
      if (
        providerPayment.amount !== payment.amount
        || providerPayment.currency !== payment.currency
        || (providerPayment.status && providerPayment.status !== 'captured')
      ) {
        throw validationError([{
          field: 'payload',
          message: 'Payment details do not match the order',
        }]);
      }
      await markSuccessfulPayment(payment, providerPayment.id, providerPayment.created_at);
      return { received: true, processed: true };
    }

    if (payload.event === 'payment.failed') {
      const providerPayment = payload.payload?.payment?.entity;
      if (!providerPayment?.order_id || !providerPayment.id) {
        return { received: true, processed: false };
      }
      await Payment.findOneAndUpdate(
        {
          razorpayOrderId: providerPayment.order_id,
          status: { $in: VERIFIABLE_PAYMENT_STATUSES },
        },
        {
          $set: {
            status: 'FAILED',
            razorpayPaymentId: providerPayment.id,
            failureReason: 'Razorpay reported a failed payment',
          },
        },
      );
      return { received: true, processed: true };
    }

    if (payload.event === 'refund.processed') {
      const refund = payload.payload?.refund?.entity;
      if (!refund?.payment_id || refund.status !== 'processed') {
        return { received: true, processed: false };
      }
      const payment = await Payment.findOne({ razorpayPaymentId: refund.payment_id });
      if (!payment || refund.amount < payment.amount) {
        return { received: true, processed: false };
      }
      await Payment.updateOne(
        { _id: payment._id, status: 'SUCCESS' },
        { $set: { status: 'REFUNDED' } },
      );
      return { received: true, processed: true };
    }

    return { received: true, processed: false };
  }

  return {
    createAdvanceOrder,
    verifyPayment,
    getHiringPayments,
    getMyPayments,
    handleWebhook,
  };
}

export const paymentService = createPaymentService();
