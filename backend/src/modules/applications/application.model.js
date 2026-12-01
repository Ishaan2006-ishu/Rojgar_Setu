import mongoose from 'mongoose';
import {
  DEFAULT_CURRENCY,
  LIMITS,
  PRICING_UNIT,
  PRICING_UNITS,
} from '../requirements/requirement.constants.js';
import {
  APPLICATION_STATUS,
  APPLICATION_STATUSES,
  MESSAGE_MAX,
} from './application.constants.js';

// Same amount/currency/unit shape as Requirement.pricing.
const offerSchema = new mongoose.Schema(
  {
    amount: {
      type: Number,
      required: true,
      min: 0,
      max: LIMITS.AMOUNT_MAX,
    },
    currency: {
      type: String,
      default: DEFAULT_CURRENCY,
      uppercase: true,
      trim: true,
    },
    unit: {
      type: String,
      enum: PRICING_UNITS,
      default: PRICING_UNIT.PER_JOB,
    },
  },
  { _id: false },
);

const applicationSchema = new mongoose.Schema(
  {
    requirement: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Requirement',
      required: true,
    },
    worker: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WorkerProfile',
      required: true,
    },
    message: { type: String, trim: true, maxlength: MESSAGE_MAX },
    offer: { type: offerSchema, default: undefined },
    status: {
      type: String,
      enum: APPLICATION_STATUSES,
      default: APPLICATION_STATUS.PENDING,
    },
    reviewedAt: { type: Date },
    // The employer's User id, matching Requirement.employer.
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    withdrawnAt: { type: Date },
  },
  { timestamps: true },
);

// The real duplicate guard: one application per worker per requirement.
applicationSchema.index({ requirement: 1, worker: 1 }, { unique: true });
applicationSchema.index({ requirement: 1, status: 1, createdAt: -1 });
applicationSchema.index({ worker: 1, status: 1, createdAt: -1 });

const Application = mongoose.model('Application', applicationSchema);

export default Application;
