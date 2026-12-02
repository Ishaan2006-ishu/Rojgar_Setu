import dotenv from 'dotenv';

dotenv.config();

const port = Number(process.env.PORT ?? 5000);
const mongoUri = process.env.MONGO_URI?.trim();
const nodeEnv = process.env.NODE_ENV ?? 'development';
const jwtSecret = process.env.JWT_SECRET;
const advancePaymentPercentageValue = process.env.PAYMENT_ADVANCE_PERCENTAGE?.trim();
const advancePaymentPercentage = advancePaymentPercentageValue
  ? Number(advancePaymentPercentageValue)
  : null;

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535');
}

if (!mongoUri) {
  throw new Error('MONGO_URI is required');
}

if (!['development', 'test', 'production'].includes(nodeEnv)) {
  throw new Error('NODE_ENV must be development, test, or production');
}

if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters long');
}

if (
  nodeEnv === 'production' &&
  jwtSecret.startsWith('replace-with-')
) {
  throw new Error('Set JWT_SECRET to a unique random value in production');
}

if (
  advancePaymentPercentage !== null
  && (
    !Number.isFinite(advancePaymentPercentage)
    || advancePaymentPercentage <= 0
    || advancePaymentPercentage > 100
  )
) {
  throw new Error('PAYMENT_ADVANCE_PERCENTAGE must be greater than 0 and no greater than 100');
}

export const env = {
  port,
  mongoUri,
  nodeEnv,
  jwtSecret,
  razorpayKeyId: process.env.RAZORPAY_KEY_ID?.trim() || null,
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET?.trim() || null,
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || null,
  advancePaymentPercentage,
};
