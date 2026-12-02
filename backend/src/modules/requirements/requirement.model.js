import mongoose from 'mongoose';
import {
  DEFAULT_CURRENCY,
  LIMITS,
  PRICING_METHOD,
  PRICING_METHODS,
  PRICING_UNIT,
  PRICING_UNITS,
  REQUIREMENT_STATUS,
  REQUIREMENT_STATUSES,
  WORK_TYPES,
} from './requirement.constants.js';

const workLocationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point',
    },
    // [longitude, latitude]; optional so area-only postings are allowed,
    // matching EmployerProfile.location.
    coordinates: {
      type: [Number],
      default: undefined,
      validate: {
        validator: (coordinates) =>
          coordinates === undefined ||
          (coordinates.length === 2 &&
            coordinates[0] >= -180 &&
            coordinates[0] <= 180 &&
            coordinates[1] >= -90 &&
            coordinates[1] <= 90),
        message: 'Location coordinates must be valid longitude and latitude',
      },
    },
    area: {
      type: String,
      required: true,
      trim: true,
      maxlength: LIMITS.LOCATION_TEXT_MAX,
    },
    city: { type: String, trim: true, maxlength: LIMITS.LOCATION_TEXT_MAX },
    address: { type: String, trim: true, maxlength: LIMITS.LOCATION_TEXT_MAX },
  },
  { _id: false },
);

const scheduleSchema = new mongoose.Schema(
  {
    startAt: { type: Date, required: true },
    endAt: { type: Date },
    durationHours: {
      type: Number,
      min: 0.5,
      max: LIMITS.DURATION_HOURS_MAX,
    },
  },
  { _id: false },
);

const pricingSchema = new mongoose.Schema(
  {
    method: {
      type: String,
      enum: PRICING_METHODS,
      required: true,
    },
    amount: {
      type: Number,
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

const requirementSchema = new mongoose.Schema(
  {
    // References the authenticated User (the auth identity). The employer's
    // profile can be resolved through EmployerProfile.userId.
    employer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: LIMITS.TITLE_MIN,
      maxlength: LIMITS.TITLE_MAX,
    },
    description: {
      type: String,
      trim: true,
      maxlength: LIMITS.DESCRIPTION_MAX,
      default: '',
    },
    // TODO: switch to Occupation/Skill references once a taxonomy exists.
    // Plain strings for now, matching WorkerProfile.occupation/skills.
    occupation: {
      type: String,
      required: true,
      trim: true,
      maxlength: LIMITS.OCCUPATION_MAX,
    },
    requiredSkills: {
      type: [{ type: String, trim: true, maxlength: LIMITS.SKILL_MAX }],
      default: [],
    },
    requiredExperienceYears: {
      type: Number,
      min: 0,
      max: LIMITS.EXPERIENCE_YEARS_MAX,
    },
    workType: {
      type: String,
      enum: WORK_TYPES,
      required: true,
    },
    workLocation: { type: workLocationSchema, required: true },
    schedule: { type: scheduleSchema, required: true },
    vacanciesTotal: {
      type: Number,
      required: true,
      min: 1,
      max: LIMITS.VACANCIES_MAX,
      validate: { validator: Number.isInteger, message: 'vacanciesTotal must be an integer' },
    },
    vacanciesFilled: {
      type: Number,
      default: 0,
      min: 0,
      validate: { validator: Number.isInteger, message: 'vacanciesFilled must be an integer' },
    },
    pricing: { type: pricingSchema, required: true },
    status: {
      type: String,
      enum: REQUIREMENT_STATUSES,
      default: REQUIREMENT_STATUS.OPEN,
    },
    closedAt: { type: Date },
    closeReason: { type: String, trim: true, maxlength: LIMITS.CLOSE_REASON_MAX },
  },
  { timestamps: true },
);

// Cross-field invariants. The service checks these first with friendlier
// errors; these validators are a backstop for any other write path.
requirementSchema.pre('validate', function enforceInvariants(next) {
  if (
    Number.isFinite(this.vacanciesTotal) &&
    Number.isFinite(this.vacanciesFilled) &&
    this.vacanciesFilled > this.vacanciesTotal
  ) {
    this.invalidate('vacanciesFilled', 'vacanciesFilled cannot exceed vacanciesTotal');
  }

  const pricing = this.pricing;
  if (pricing?.method === PRICING_METHOD.FIXED && !(pricing.amount > 0)) {
    this.invalidate('pricing.amount', 'A fixed price requires an amount greater than 0');
  }
  if (pricing?.method === PRICING_METHOD.OPEN_TO_OFFERS && pricing.amount != null) {
    this.invalidate('pricing.amount', 'open_to_offers pricing must not include an amount');
  }

  const schedule = this.schedule;
  if (schedule?.startAt && schedule.endAt && schedule.endAt <= schedule.startAt) {
    this.invalidate('schedule.endAt', 'endAt must be after startAt');
  }

  next();
});

requirementSchema.index({ status: 1, createdAt: -1 });
requirementSchema.index({ employer: 1, status: 1, createdAt: -1 });
// Partial index (area-only postings have no coordinates). MongoDB only uses it
// for $near/$geoWithin when the query also includes
// `'workLocation.coordinates': { $exists: true }`.
requirementSchema.index(
  { workLocation: '2dsphere' },
  { partialFilterExpression: { 'workLocation.coordinates': { $exists: true } } },
);

const Requirement = mongoose.model('Requirement', requirementSchema);

export default Requirement;
