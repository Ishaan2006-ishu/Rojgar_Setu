import mongoose from 'mongoose';
import { validationError } from '../requirements/requirement.errors.js';

function assertObjectId(value, field) {
  if (!mongoose.isValidObjectId(value)) {
    throw validationError([{ field, message: `${field} must be a valid ID` }]);
  }
}

export function validateCreateOrder(req, res, next) {
  try {
    assertObjectId(req.body?.hiringId, 'hiringId');
    req.validatedBody = { hiringId: req.body.hiringId };
    next();
  } catch (error) {
    next(error);
  }
}

export function validateVerifyPayment(req, res, next) {
  try {
    const {
      paymentRecordId,
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: razorpayPaymentId,
      razorpay_signature: razorpaySignature,
    } = req.body ?? {};
    assertObjectId(paymentRecordId, 'paymentRecordId');

    const details = [];
    for (const [field, value] of Object.entries({
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: razorpayPaymentId,
      razorpay_signature: razorpaySignature,
    })) {
      if (typeof value !== 'string' || value.trim().length === 0 || value.length > 200) {
        details.push({ field, message: `${field} is required` });
      }
    }
    if (
      typeof razorpaySignature === 'string'
      && !/^[a-f\d]{64}$/i.test(razorpaySignature)
    ) {
      details.push({ field: 'razorpay_signature', message: 'Invalid signature format' });
    }
    if (details.length) throw validationError(details);

    req.validatedBody = {
      paymentRecordId,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    };
    next();
  } catch (error) {
    next(error);
  }
}

export function validateHiringPaymentId(req, res, next) {
  try {
    assertObjectId(req.params.hiringId, 'hiringId');
    next();
  } catch (error) {
    next(error);
  }
}
