import mongoose from 'mongoose';
import { validationError } from '../requirements/requirement.errors.js';

const COMPENSATION_TYPES = ['Hourly', 'Daily', 'Monthly', 'Fixed'];
const HIRING_STATUSES = [
  'Pending',
  'Accepted',
  'Rejected',
  'Active',
  'Completed',
  'Cancelled',
];
const CREATE_FIELDS = [
  'title',
  'workerId',
  'jobId',
  'applicationId',
  'invitationId',
  'compensationAmount',
  'compensationType',
  'workDuration',
  'workingHours',
  'weeklyOff',
  'startDate',
  'endDate',
  'terms',
];
const RESPONSE_ACTIONS = Object.freeze({
  Accepted: 'Accepted',
  Rejected: 'Rejected',
  accept: 'Accepted',
  reject: 'Rejected',
});

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

export const VALID_STATUS_TRANSITIONS = Object.freeze({
  Pending: Object.freeze(['Accepted', 'Rejected', 'Cancelled']),
  Accepted: Object.freeze(['Active', 'Cancelled']),
  Rejected: Object.freeze([]),
  Active: Object.freeze(['Completed', 'Cancelled']),
  Completed: Object.freeze([]),
  Cancelled: Object.freeze([]),
});

function readBody(body) {
  const value = body === undefined ? {} : body;
  if (!isPlainObject(value)) {
    throw validationError([{ field: 'body', message: 'Request body must be a JSON object' }]);
  }
  return value;
}

function rejectUnknownFields(details, body, allowedFields) {
  for (const field of Object.keys(body)) {
    if (!allowedFields.includes(field)) {
      details.push({ field, message: `${field} is not allowed` });
    }
  }
}

function readObjectId(details, body, field, { required = false, nullable = false } = {}) {
  const value = body[field];
  if (value === undefined || (nullable && value === null)) {
    if (required) details.push({ field, message: `${field} is required` });
    return value;
  }
  if (
    typeof value !== 'string'
    || !mongoose.isValidObjectId(value)
    || !/^[a-f\d]{24}$/i.test(value)
  ) {
    details.push({ field, message: `${field} must be a valid Mongo ObjectId` });
    return undefined;
  }
  return value;
}

function readOptionalString(details, body, field) {
  const value = body[field];
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    details.push({ field, message: `${field} must be a string` });
    return undefined;
  }
  return value.trim();
}

function hasValidIsoDate(value) {
  if (typeof value !== 'string') return false;
  const normalized = value.trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);
  const dateTime =
    /^(\d{4})-(\d{2})-(\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?$/i
      .exec(normalized);
  const match = dateOnly ?? dateTime;
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const calendarDate = new Date(0);
  calendarDate.setUTCFullYear(year, month - 1, day);
  calendarDate.setUTCHours(0, 0, 0, 0);
  if (
    calendarDate.getUTCFullYear() !== year
    || calendarDate.getUTCMonth() !== month - 1
    || calendarDate.getUTCDate() !== day
  ) {
    return false;
  }
  return !Number.isNaN(new Date(normalized).getTime());
}

function readDate(details, body, field, { required = false, nullable = false } = {}) {
  const value = body[field];
  if (value === undefined || (nullable && value === null)) {
    if (required) details.push({ field, message: `${field} is required` });
    return value;
  }
  if (!hasValidIsoDate(value)) {
    details.push({ field, message: `${field} must be a valid ISO date` });
    return undefined;
  }
  return new Date(value.trim());
}

function throwIfInvalid(details) {
  if (details.length) throw validationError(details);
}

export function validateCreateHiring(req, res, next) {
  const body = readBody(req.body);
  const details = [];
  rejectUnknownFields(details, body, CREATE_FIELDS);

  let title;
  if (typeof body.title !== 'string' || !body.title.trim()) {
    details.push({ field: 'title', message: 'title is required and must not be empty' });
  } else {
    title = body.title.trim();
  }

  const workerId = readObjectId(details, body, 'workerId', { required: true });
  const jobId = readObjectId(details, body, 'jobId', { nullable: true });
  const applicationId = readObjectId(details, body, 'applicationId', { nullable: true });
  const invitationId = readObjectId(details, body, 'invitationId', { nullable: true });
  if (
    (body.applicationId === undefined || body.applicationId === null)
    && (body.invitationId === undefined || body.invitationId === null)
  ) {
    details.push({
      field: 'applicationId',
      message: 'At least one of applicationId or invitationId is required',
    });
  }

  const compensationAmount = body.compensationAmount;
  if (
    typeof compensationAmount !== 'number'
    || !Number.isFinite(compensationAmount)
    || compensationAmount <= 0
  ) {
    details.push({
      field: 'compensationAmount',
      message: 'compensationAmount must be a number greater than 0',
    });
  }

  const compensationType = body.compensationType;
  if (!COMPENSATION_TYPES.includes(compensationType)) {
    details.push({
      field: 'compensationType',
      message: `compensationType must be one of: ${COMPENSATION_TYPES.join(', ')}`,
    });
  }

  const workDuration = readOptionalString(details, body, 'workDuration');
  const workingHours = readOptionalString(details, body, 'workingHours');
  const weeklyOff = readOptionalString(details, body, 'weeklyOff');
  if (!workDuration) {
    details.push({ field: 'workDuration', message: 'workDuration is required' });
  }
  if (!workingHours) {
    details.push({ field: 'workingHours', message: 'workingHours is required' });
  }
  if (!weeklyOff) {
    details.push({ field: 'weeklyOff', message: 'weeklyOff is required' });
  }
  const terms = readOptionalString(details, body, 'terms');
  const startDate = readDate(details, body, 'startDate', { required: true });
  const endDate = readDate(details, body, 'endDate', { nullable: true });
  if (
    startDate instanceof Date
    && endDate instanceof Date
    && endDate.getTime() < startDate.getTime()
  ) {
    details.push({ field: 'endDate', message: 'endDate must be on or after startDate' });
  }

  throwIfInvalid(details);
  req.validatedBody = {
    title,
    workerId,
    ...(jobId !== undefined && { jobId }),
    ...(applicationId !== undefined && { applicationId }),
    ...(invitationId !== undefined && { invitationId }),
    compensationAmount,
    compensationType,
    ...(workDuration !== undefined && { workDuration }),
    ...(workingHours !== undefined && { workingHours }),
    ...(weeklyOff !== undefined && { weeklyOff }),
    startDate,
    ...(endDate !== undefined && { endDate }),
    ...(terms !== undefined && { terms }),
  };
  next();
}

export function validateRespondHiring(req, res, next) {
  const body = readBody(req.body);
  const details = [];
  rejectUnknownFields(details, body, ['action', 'status']);

  if (body.action !== undefined && body.status !== undefined) {
    details.push({ field: 'action', message: 'Provide either action or status, not both' });
  }
  const field = body.action !== undefined ? 'action' : 'status';
  const value = body[field];
  const normalized = Object.hasOwn(RESPONSE_ACTIONS, value)
    ? RESPONSE_ACTIONS[value]
    : undefined;
  if (!normalized) {
    details.push({
      field,
      message: 'action or status must be Accepted, Rejected, accept, or reject',
    });
  }

  throwIfInvalid(details);
  req.validatedBody = { status: normalized };
  next();
}

export function validateUpdateHiringStatus(req, res, next) {
  const body = readBody(req.body);
  const details = [];
  rejectUnknownFields(details, body, ['status']);
  if (!HIRING_STATUSES.includes(body.status)) {
    details.push({
      field: 'status',
      message: `status must be one of: ${HIRING_STATUSES.join(', ')}`,
    });
  }

  throwIfInvalid(details);
  req.validatedBody = { status: body.status };
  next();
}

export function validateHiringId(req, res, next) {
  const details = [];
  readObjectId(details, { id: req.params.id }, 'id', { required: true });
  throwIfInvalid(details);
  next();
}

export function validateReportProblem(req, res, next) {
  const body = readBody(req.body);
  const details = [];
  rejectUnknownFields(details, body, ['description']);
  if (typeof body.description !== 'string' || !body.description.trim()) {
    details.push({ field: 'description', message: 'description is required' });
  } else if (body.description.trim().length > 2000) {
    details.push({ field: 'description', message: 'description must be 2000 characters or fewer' });
  }
  throwIfInvalid(details);
  req.validatedBody = { description: body.description.trim() };
  next();
}
