import {
  LIMITS,
  PAGINATION,
  PRICING_UNITS,
} from '../requirements/requirement.constants.js';
import { validationError } from '../requirements/requirement.errors.js';
import {
  APPLICATION_STATUSES,
  MESSAGE_MAX,
  REVIEW_STATUSES,
} from './application.constants.js';

// Request-shape validation only. Rules that depend on the requirement (such as
// whether an offer is needed) live in application.service.js.

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

function throwIfAny(details) {
  if (details.length) {
    throw validationError(details);
  }
}

function rejectUnknownKeys(details, object, allowed, prefix = '') {
  for (const key of Object.keys(object)) {
    if (!allowed.includes(key)) {
      details.push({ field: `${prefix}${key}`, message: `${prefix}${key} is not allowed` });
    }
  }
}

function readBody(body) {
  // A request without a body is treated as an empty object.
  const value = body === undefined ? {} : body;
  if (!isPlainObject(value)) {
    throw validationError([{ field: 'body', message: 'Request body must be a JSON object' }]);
  }
  return value;
}

function readMessage(details, value) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    details.push({ field: 'message', message: 'message must be a string' });
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed.length > MESSAGE_MAX) {
    details.push({ field: 'message', message: `message must be ${MESSAGE_MAX} characters or fewer` });
    return undefined;
  }
  return trimmed || undefined;
}

function readOffer(details, value) {
  if (value === undefined) return undefined;
  if (!isPlainObject(value)) {
    details.push({ field: 'offer', message: 'offer must be an object' });
    return undefined;
  }
  rejectUnknownKeys(details, value, ['amount', 'currency', 'unit'], 'offer.');

  const offer = {};
  const { amount, currency, unit } = value;
  if (!Number.isFinite(amount) || amount <= 0 || amount > LIMITS.AMOUNT_MAX) {
    details.push({
      field: 'offer.amount',
      message: `offer.amount must be a number greater than 0 and at most ${LIMITS.AMOUNT_MAX}`,
    });
  } else {
    offer.amount = amount;
  }

  if (currency !== undefined) {
    if (typeof currency !== 'string' || !/^[A-Za-z]{3}$/.test(currency.trim())) {
      details.push({ field: 'offer.currency', message: 'offer.currency must be a 3-letter ISO 4217 code' });
    } else {
      offer.currency = currency.trim().toUpperCase();
    }
  }

  if (unit !== undefined) {
    if (!PRICING_UNITS.includes(unit)) {
      details.push({ field: 'offer.unit', message: `offer.unit must be one of: ${PRICING_UNITS.join(', ')}` });
    } else {
      offer.unit = unit;
    }
  }

  return offer;
}

export function validateApply(req, res, next) {
  const body = readBody(req.body);
  const details = [];
  rejectUnknownKeys(details, body, ['message', 'offer']);
  const message = readMessage(details, body.message);
  const offer = readOffer(details, body.offer);
  throwIfAny(details);
  req.validatedBody = { message, offer };
  next();
}

export function validateWithdraw(req, res, next) {
  const details = [];
  rejectUnknownKeys(details, readBody(req.body), []);
  throwIfAny(details);
  next();
}

export function validateStatusUpdate(req, res, next) {
  const body = readBody(req.body);
  const details = [];
  rejectUnknownKeys(details, body, ['status']);
  if (!REVIEW_STATUSES.includes(body.status)) {
    details.push({ field: 'status', message: `status must be one of: ${REVIEW_STATUSES.join(', ')}` });
  }
  throwIfAny(details);
  req.validatedBody = { status: body.status };
  next();
}

// Repeated query params arrive as arrays, which fail the string check.
function readPositiveInt(details, value, field, fallback) {
  if (value === undefined) return fallback;
  if (
    typeof value !== 'string' ||
    !/^\d+$/.test(value) ||
    !Number.isSafeInteger(Number(value)) ||
    Number(value) < 1
  ) {
    details.push({ field, message: `${field} must be a positive integer` });
    return fallback;
  }
  return Number(value);
}

export function validateListQuery(req, res, next) {
  const query = req.query ?? {};
  const details = [];
  rejectUnknownKeys(details, query, ['page', 'limit', 'status']);
  const page = readPositiveInt(details, query.page, 'page', PAGINATION.DEFAULT_PAGE);
  const limit = readPositiveInt(details, query.limit, 'limit', PAGINATION.DEFAULT_LIMIT);
  if (query.status !== undefined && !APPLICATION_STATUSES.includes(query.status)) {
    details.push({ field: 'status', message: `status must be one of: ${APPLICATION_STATUSES.join(', ')}` });
  }
  throwIfAny(details);
  // Oversized limits are capped, matching the requirements list endpoints.
  req.validatedQuery = {
    page,
    limit: Math.min(limit, PAGINATION.MAX_LIMIT),
    status: query.status,
  };
  next();
}

export function validateApplicationId(req, res, next) {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) {
    throw validationError(
      [{ field: 'id', message: 'id must be a valid application id' }],
      'Invalid application id',
    );
  }
  next();
}
