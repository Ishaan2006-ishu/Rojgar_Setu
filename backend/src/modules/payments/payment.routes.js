import { Router } from 'express';
import { requireAuthentication } from '../auth/auth.middleware.js';
import {
  createFinalOrderHandler,
  createOrderHandler,
  getHiringPaymentsHandler,
  getMyPaymentsHandler,
  razorpayWebhookHandler,
  verifyPaymentHandler,
} from './payment.controller.js';
import {
  validateCreateOrder,
  validateHiringPaymentId,
  validateVerifyPayment,
} from './payment.validation.js';

const router = Router();

router.post('/webhook', razorpayWebhookHandler);
router.use(requireAuthentication);
router.post('/create-order', validateCreateOrder, createOrderHandler);
router.post('/create-final-order', validateCreateOrder, createFinalOrderHandler);
router.post('/verify', validateVerifyPayment, verifyPaymentHandler);
router.get('/hiring/:hiringId', validateHiringPaymentId, getHiringPaymentsHandler);
router.get('/my-payments', getMyPaymentsHandler);

export default router;
