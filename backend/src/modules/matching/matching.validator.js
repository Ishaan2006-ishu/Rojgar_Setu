import mongoose from 'mongoose';
import { createAuthError } from '../auth/auth.service.js';
import { PAGINATION } from '../requirements/requirement.constants.js';

const ALLOWED_QUERY_PARAMETERS = new Set(['page', 'limit']);

function parsePositiveInteger(value, field, maximum) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw createAuthError(400, `${field} must be a positive integer`);
  }
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > maximum) {
    throw createAuthError(400, `${field} must be between 1 and ${maximum}`);
  }
  return number;
}

export function validateMatchingPagination(req, res, next) {
  try {
    for (const field of Object.keys(req.query)) {
      if (!ALLOWED_QUERY_PARAMETERS.has(field)) {
        throw createAuthError(400, `Unsupported query parameter: ${field}`);
      }
    }

    req.matchingPagination = {
      page: parsePositiveInteger(req.query.page, 'page', 1_000_000) ?? PAGINATION.DEFAULT_PAGE,
      limit: parsePositiveInteger(req.query.limit, 'limit', PAGINATION.MAX_LIMIT) ?? PAGINATION.DEFAULT_LIMIT,
    };
    next();
  } catch (error) {
    next(error);
  }
}

export function validateMatchingJobId(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.jobId)) {
    return next(createAuthError(400, 'Job id is invalid'));
  }
  next();
}
