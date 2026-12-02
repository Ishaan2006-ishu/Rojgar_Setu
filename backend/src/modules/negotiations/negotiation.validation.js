import mongoose from 'mongoose';
import { validationError } from '../requirements/requirement.errors.js';

const COMPENSATION_TYPES = ['Hourly', 'Daily', 'Monthly', 'Fixed'];
const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

function readBody(body) {
  if (!isPlainObject(body)) {
    throw validationError([{ field: 'body', message: 'Request body must be a JSON object' }]);
  }
  return body;
}

function validDate(value) {
  if (
    typeof value !== 'string'
    || !/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value)
    || Number.isNaN(Date.parse(value))
  ) {
    return false;
  }
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(0, 0, 0, 0);
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

export function validateCounteroffer(req, res, next) {
  const body = readBody(req.body);
  const fields = [
    'compensationAmount',
    'compensationType',
    'workingHours',
    'weeklyOff',
    'jobDuration',
    'startDate',
    'additionalTerms',
  ];
  const details = [];
  for (const field of Object.keys(body)) {
    if (!fields.includes(field)) details.push({ field, message: `${field} is not allowed` });
  }

  if (
    typeof body.compensationAmount !== 'number'
    || !Number.isFinite(body.compensationAmount)
    || body.compensationAmount <= 0
  ) {
    details.push({
      field: 'compensationAmount',
      message: 'compensationAmount must be a number greater than 0',
    });
  }
  if (!COMPENSATION_TYPES.includes(body.compensationType)) {
    details.push({
      field: 'compensationType',
      message: `compensationType must be one of: ${COMPENSATION_TYPES.join(', ')}`,
    });
  }
  for (const field of ['workingHours', 'weeklyOff', 'jobDuration']) {
    if (typeof body[field] !== 'string' || !body[field].trim()) {
      details.push({ field, message: `${field} is required and must not be empty` });
    }
  }
  if (!validDate(body.startDate)) {
    details.push({ field: 'startDate', message: 'startDate must be a valid ISO date' });
  }
  if (body.additionalTerms !== undefined && typeof body.additionalTerms !== 'string') {
    details.push({ field: 'additionalTerms', message: 'additionalTerms must be a string' });
  }
  if (details.length) throw validationError(details);

  req.validatedBody = {
    compensationAmount: body.compensationAmount,
    compensationType: body.compensationType,
    workingHours: body.workingHours.trim(),
    weeklyOff: body.weeklyOff.trim(),
    jobDuration: body.jobDuration.trim(),
    startDate: new Date(body.startDate),
    ...(body.additionalTerms !== undefined && { additionalTerms: body.additionalTerms.trim() }),
  };
  next();
}

export function validateRespondOffer(req, res, next) {
  const body = readBody(req.body);
  const decision = body.decision ?? body.action;
  const allowedFields = body.decision === undefined ? ['action'] : ['decision'];
  const details = Object.keys(body)
    .filter((field) => !allowedFields.includes(field))
    .map((field) => ({ field, message: `${field} is not allowed` }));
  if (!['Accept', 'Reject', 'accept', 'reject', 'Accepted', 'Rejected'].includes(decision)) {
    details.push({ field: 'decision', message: 'decision must be Accept or Reject' });
  }
  if (details.length) throw validationError(details);
  req.validatedBody = { decision };
  next();
}

export function validateHiringId(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.hiringId)) {
    throw validationError([{ field: 'hiringId', message: 'hiringId must be a valid Mongo ObjectId' }]);
  }
  next();
}

export function validateOfferId(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.offerId)) {
    throw validationError([{ field: 'offerId', message: 'offerId must be a valid Mongo ObjectId' }]);
  }
  next();
}
