import mongoose from 'mongoose';

const PAYMENT_STATUSES = ['CREATED', 'PENDING', 'SUCCESS', 'FAILED', 'REFUNDED'];
const PAYMENT_TYPES = ['ADVANCE', 'FINAL'];

const paymentSchema = new mongoose.Schema(
  {
    hiringId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hiring',
      required: true,
    },
    employerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    workerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WorkerProfile',
      required: true,
    },
    razorpayOrderId: { type: String, unique: true, sparse: true },
    razorpayPaymentId: { type: String, unique: true, sparse: true },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isSafeInteger,
        message: 'amount must be an integer in the currency smallest unit',
      },
    },
    currency: { type: String, required: true, default: 'INR', enum: ['INR'] },
    paymentType: { type: String, required: true, enum: PAYMENT_TYPES },
    status: { type: String, required: true, enum: PAYMENT_STATUSES, default: 'CREATED' },
    advancePercentage: { type: Number, min: 0.01, max: 100 },
    paidAt: { type: Date },
    failureReason: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true },
);

paymentSchema.index({ employerId: 1, createdAt: -1 });
paymentSchema.index({ workerId: 1, createdAt: -1 });
paymentSchema.index(
  { hiringId: 1, paymentType: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['CREATED', 'PENDING'] } },
    name: 'one_active_payment_per_hiring_type',
  },
);
paymentSchema.index(
  { hiringId: 1, paymentType: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'SUCCESS' },
    name: 'one_successful_payment_per_hiring_type',
  },
);

const Payment = mongoose.model('Payment', paymentSchema);

export { PAYMENT_STATUSES, PAYMENT_TYPES };
export default Payment;
