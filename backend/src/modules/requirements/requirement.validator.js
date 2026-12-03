import mongoose from 'mongoose';
import {
  LIMITS,
  PAGINATION,
  PRICING_METHODS,
  PRICING_UNITS,
  REQUIREMENT_STATUSES,
  WORK_TYPES,
} from './requirement.constants.js';
import { validationError } from './requirement.errors.js';

// Request-shape validation only. Cross-field and state-dependent business
// rules (pricing consistency, vacancies vs filled, start in the past) live in
// requirement.service.js so they run on the merged result of an update.

const EDITABLE_FIELDS = [
  'title',
  'description',
  'occupation',
  'requiredSkills',
  'requiredExperienceYears',
  'workType',
  'workLocation',
  'schedule',
  'vacanciesTotal',
  'pricing',
];

// Fields a client may never set. Rejected explicitly (instead of silently
// stripped like other unknown fields) so callers notice the mistake.
const PROTECTED_FIELDS = [
  '_id',
  'employer',
  'status',
  'vacanciesFilled',
  'closedAt',
  'closeReason',
  'createdAt',
  'updatedAt',
];

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

class Collector {
  constructor() {
    this.details = [];
  }

  add(field, message) {
    this.details.push({ field, message });
  }

  throwIfAny() {
    if (this.details.length) {
      throw validationError(this.details);
    }
  }
}

function readString(errors, value, field, { min = 1, max, required = false } = {}) {
  if (value === undefined) {
    if (required) errors.add(field, `${field} is required`);
    return undefined;
  }
  if (typeof value !== 'string') {
    errors.add(field, `${field} must be a string`);
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed.length < min) {
    errors.add(
      field,
      min <= 1 ? `${field} must not be empty` : `${field} must be at least ${min} characters`,
    );
    return undefined;
  }
  if (max !== undefined && trimmed.length > max) {
    errors.add(field, `${field} must be ${max} characters or fewer`);
    return undefined;
  }
  return trimmed;
}

// Optional text that may be cleared with null.
function readNullableString(errors, value, field, max) {
  if (value === null) return null;
  return readString(errors, value, field, { max });
}

function readNumber(errors, value, field, { min, max, integer = false, nullable = false }) {
  if (value === undefined) return undefined;
  if (value === null && nullable) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    errors.add(field, `${field} must be a number`);
    return undefined;
  }
  if (integer && !Number.isInteger(value)) {
    errors.add(field, `${field} must be an integer`);
    return undefined;
  }
  if (value < min || value > max) {
    errors.add(field, `${field} must be between ${min} and ${max}`);
    return undefined;
  }
  return value;
}

function readDate(errors, value, field, { nullable = false } = {}) {
  if (value === undefined) return undefined;
  if (value === null && nullable) return null;
  if (typeof value !== 'string' || !value.trim()) {
    errors.add(field, `${field} must be an ISO 8601 date-time string`);
    return undefined;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    errors.add(field, `${field} must be a valid date-time`);
    return undefined;
  }
  return date;
}

function readEnum(errors, value, field, allowed, { required = false } = {}) {
  if (value === undefined) {
    if (required) errors.add(field, `${field} is required`);
    return undefined;
  }
  if (!allowed.includes(value)) {
    errors.add(field, `${field} must be one of: ${allowed.join(', ')}`);
    return undefined;
  }
  return value;
}

function readSkills(errors, value) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) {
    errors.add('requiredSkills', 'requiredSkills must be an array of strings');
    return undefined;
  }
  if (value.length > LIMITS.SKILLS_MAX_COUNT) {
    errors.add('requiredSkills', `requiredSkills can contain at most ${LIMITS.SKILLS_MAX_COUNT} items`);
    return undefined;
  }

  const skills = [];
  const seen = new Set();
  value.forEach((skill, index) => {
    const parsed = readString(errors, skill, `requiredSkills[${index}]`, { max: LIMITS.SKILL_MAX });
    if (parsed !== undefined && !seen.has(parsed.toLowerCase())) {
      seen.add(parsed.toLowerCase());
      skills.push(parsed);
    }
  });
  return skills;
}

function readObject(errors, value, field, required) {
  if (value === undefined) {
    if (required) errors.add(field, `${field} is required`);
    return undefined;
  }
  if (!isPlainObject(value)) {
    errors.add(field, `${field} must be an object`);
    return undefined;
  }
  return value;
}

function readWorkLocation(errors, value, isCreate) {
  const input = readObject(errors, value, 'workLocation', isCreate);
  if (!input) return undefined;

  const location = {};
  const area = readString(errors, input.area, 'workLocation.area', {
    max: LIMITS.LOCATION_TEXT_MAX,
    required: isCreate,
  });
  if (area !== undefined) location.area = area;

  for (const key of ['city', 'address']) {
    const parsed = readNullableString(errors, input[key], `workLocation.${key}`, LIMITS.LOCATION_TEXT_MAX);
    if (parsed !== undefined) location[key] = parsed;
  }

  if (input.coordinates === null) {
    location.coordinates = null;
  } else if (input.coordinates !== undefined) {
    const coordinates = input.coordinates;
    if (
      !Array.isArray(coordinates) ||
      coordinates.length !== 2 ||
      !coordinates.every((n) => typeof n === 'number' && Number.isFinite(n)) ||
      coordinates[0] < -180 ||
      coordinates[0] > 180 ||
      coordinates[1] < -90 ||
      coordinates[1] > 90
    ) {
      errors.add('workLocation.coordinates', 'workLocation.coordinates must be [longitude, latitude]');
    } else {
      location.coordinates = [...coordinates];
    }
  }
  return location;
}

function readSchedule(errors, value, isCreate) {
  const input = readObject(errors, value, 'schedule', isCreate);
  if (!input) return undefined;

  const schedule = {};
  const startAt = readDate(errors, input.startAt, 'schedule.startAt');
  if (startAt !== undefined) schedule.startAt = startAt;
  else if (isCreate && input.startAt === undefined) errors.add('schedule.startAt', 'schedule.startAt is required');

  const endAt = readDate(errors, input.endAt, 'schedule.endAt', { nullable: true });
  if (endAt !== undefined) schedule.endAt = endAt;

  const durationHours = readNumber(errors, input.durationHours, 'schedule.durationHours', {
    min: 0.5,
    max: LIMITS.DURATION_HOURS_MAX,
    nullable: true,
  });
  if (durationHours !== undefined) schedule.durationHours = durationHours;

  return schedule;
}

function readPricing(errors, value, isCreate) {
  const input = readObject(errors, value, 'pricing', isCreate);
  if (!input) return undefined;

  const pricing = {};
  const method = readEnum(errors, input.method, 'pricing.method', PRICING_METHODS, { required: isCreate });
  if (method !== undefined) pricing.method = method;

  const amount = readNumber(errors, input.amount, 'pricing.amount', {
    min: 0,
    max: LIMITS.AMOUNT_MAX,
    nullable: true,
  });
  if (amount !== undefined) pricing.amount = amount;

  if (input.currency !== undefined) {
    if (typeof input.currency !== 'string' || !/^[A-Za-z]{3}$/.test(input.currency.trim())) {
      errors.add('pricing.currency', 'pricing.currency must be a 3-letter ISO 4217 code');
    } else {
      pricing.currency = input.currency.trim().toUpperCase();
    }
  }

  const unit = readEnum(errors, input.unit, 'pricing.unit', PRICING_UNITS);
  if (unit !== undefined) pricing.unit = unit;

  return pricing;
}

function sanitizeRequirementBody(body, isCreate) {
  if (!isPlainObject(body)) {
    throw validationError([{ field: 'body', message: 'Request body must be a JSON object' }]);
  }

  const errors = new Collector();
  for (const field of PROTECTED_FIELDS) {
    if (Object.hasOwn(body, field)) {
      errors.add(field, `${field} cannot be set through this endpoint`);
    }
  }

  const result = {
    title: readString(errors, body.title, 'title', {
      min: LIMITS.TITLE_MIN,
      max: LIMITS.TITLE_MAX,
      required: isCreate,
    }),
    description:
      body.description === undefined
        ? undefined
        : readString(errors, body.description, 'description', { min: 0, max: LIMITS.DESCRIPTION_MAX }),
    occupation: readString(errors, body.occupation, 'occupation', {
      max: LIMITS.OCCUPATION_MAX,
      required: isCreate,
    }),
    requiredSkills: readSkills(errors, body.requiredSkills),
    requiredExperienceYears: readNumber(
      errors,
      body.requiredExperienceYears,
      'requiredExperienceYears',
      { min: 0, max: LIMITS.EXPERIENCE_YEARS_MAX },
    ),
    workType: readEnum(errors, body.workType, 'workType', WORK_TYPES, { required: isCreate }),
    workLocation: readWorkLocation(errors, body.workLocation, isCreate),
    schedule: readSchedule(errors, body.schedule, isCreate),
    vacanciesTotal: readNumber(errors, body.vacanciesTotal, 'vacanciesTotal', {
      min: 1,
      max: LIMITS.VACANCIES_MAX,
      integer: true,
    }),
    pricing: readPricing(errors, body.pricing, isCreate),
  };
  if (isCreate && body.vacanciesTotal === undefined) {
    errors.add('vacanciesTotal', 'vacanciesTotal is required');
  }

  errors.throwIfAny();

  // Drop unset keys; unknown fields were never copied (stripped).
  const sanitized = Object.fromEntries(
    EDITABLE_FIELDS.filter((field) => result[field] !== undefined).map((field) => [field, result[field]]),
  );
  if (!isCreate && Object.keys(sanitized).length === 0) {
    throw validationError(
      [{ field: 'body', message: `Provide at least one of: ${EDITABLE_FIELDS.join(', ')}` }],
      'No updatable fields provided',
    );
  }
  return sanitized;
}

function readPositiveInt(errors, value, field, fallback) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value) || Number(value) < 1) {
    errors.add(field, `${field} must be a positive integer`);
    return fallback;
  }
  return Number(value);
}

function readPagination(errors, query) {
  const page = readPositiveInt(errors, query.page, 'page', PAGINATION.DEFAULT_PAGE);
  const limit = readPositiveInt(errors, query.limit, 'limit', PAGINATION.DEFAULT_LIMIT);
  return { page, limit: Math.min(limit, PAGINATION.MAX_LIMIT) };
}

// Repeated query params arrive as arrays; treat that as invalid input.
function readQueryString(errors, value, field, max) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    errors.add(field, `${field} must be a single value`);
    return undefined;
  }
  return readString(errors, value, field, { max });
}

export function validateCreateRequirement(req, res, next) {
  req.validatedBody = sanitizeRequirementBody(req.body, true);
  next();
}

export function validateUpdateRequirement(req, res, next) {
  req.validatedBody = sanitizeRequirementBody(req.body, false);
  next();
}

export function validateCloseRequirement(req, res, next) {
  const body = req.body ?? {};
  if (!isPlainObject(body)) {
    throw validationError([{ field: 'body', message: 'Request body must be a JSON object' }]);
  }
  const errors = new Collector();
  const reason = readString(errors, body.reason, 'reason', { max: LIMITS.CLOSE_REASON_MAX });
  errors.throwIfAny();
  req.validatedBody = reason === undefined ? {} : { reason };
  next();
}

export function validateListOpenQuery(req, res, next) {
  const errors = new Collector();
  const query = req.query ?? {};
  const filters = {
    ...readPagination(errors, query),
    occupation: readQueryString(errors, query.occupation, 'occupation', LIMITS.OCCUPATION_MAX),
    pricingMethod:
      query.pricingMethod === undefined
        ? undefined
        : readEnum(errors, query.pricingMethod, 'pricingMethod', PRICING_METHODS),
  };
  errors.throwIfAny();
  req.validatedQuery = filters;
  next();
}

export function validateListMyQuery(req, res, next) {
  const errors = new Collector();
  const query = req.query ?? {};
  const filters = {
    ...readPagination(errors, query),
    status:
      query.status === undefined
        ? undefined
        : readEnum(errors, query.status, 'status', REQUIREMENT_STATUSES),
  };
  errors.throwIfAny();
  req.validatedQuery = filters;
  next();
}

export function validateRequirementId(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id) || !/^[a-f\d]{24}$/i.test(req.params.id)) {
    throw validationError([{ field: 'id', message: 'id must be a valid requirement id' }], 'Invalid requirement id');
  }
  next();
}
