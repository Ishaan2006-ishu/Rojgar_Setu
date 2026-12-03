import { paymentService } from './payment.service.js';

function forwardErrors(handler) {
  return async function handleRequest(req, res, next) {
    try {
      await handler(req, res);
    } catch (error) {
      next(error);
    }
  };
}

export const createOrderHandler = forwardErrors(async (req, res) => {
  const { hiringId } = req.validatedBody;
  const result = await paymentService.createAdvanceOrder(req.user.id, hiringId);
  res.status(201).json({ success: true, data: result });
});

export const createFinalOrderHandler = forwardErrors(async (req, res) => {
  const { hiringId } = req.validatedBody;
  const result = await paymentService.createFinalOrder(req.user.id, hiringId);
  res.status(201).json({ success: true, data: result });
});

export const verifyPaymentHandler = forwardErrors(async (req, res) => {
  const payment = await paymentService.verifyPayment(req.user.id, req.validatedBody);
  res.status(200).json({ success: true, data: payment });
});

export const getHiringPaymentsHandler = forwardErrors(async (req, res) => {
  const result = await paymentService.getHiringPayments(req.user.id, req.params.hiringId);
  res.status(200).json({ success: true, data: result });
});

export const getMyPaymentsHandler = forwardErrors(async (req, res) => {
  const payments = await paymentService.getMyPayments(req.user.id);
  res.status(200).json({ success: true, data: payments });
});

export const razorpayWebhookHandler = forwardErrors(async (req, res) => {
  const result = await paymentService.handleWebhook(
    req.rawBody,
    req.get('x-razorpay-signature'),
  );
  res.status(200).json({ success: true, data: result });
});
