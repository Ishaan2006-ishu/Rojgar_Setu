import mongoose from 'mongoose';
import { validationError } from '../requirements/requirement.errors.js';

function validateId(value, field) {
  if (!mongoose.isValidObjectId(value) || !/^[a-f\d]{24}$/i.test(value)) {
    throw validationError([{ field, message: `${field} must be a valid Mongo ObjectId` }]);
  }
}

export function validateApplicationId(req, res, next) {
  validateId(req.params.applicationId, 'applicationId');
  next();
}

export function validateHiringId(req, res, next) {
  validateId(req.params.hiringId, 'hiringId');
  next();
}

export function validateConversationId(req, res, next) {
  validateId(req.params.conversationId, 'conversationId');
  next();
}

export function validateMessagesQuery(req, res, next) {
  const details = [];
  for (const key of Object.keys(req.query)) {
    if (!['before', 'limit'].includes(key)) {
      details.push({ field: key, message: `${key} is not allowed` });
    }
  }

  let before;
  if (req.query.before !== undefined) {
    try {
      validateId(req.query.before, 'before');
      before = req.query.before;
    } catch (error) {
      details.push(...(error.details ?? [{ field: 'before', message: 'before is invalid' }]));
    }
  }

  const limit = req.query.limit === undefined ? 50 : Number(req.query.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    details.push({ field: 'limit', message: 'limit must be an integer from 1 to 100' });
  }
  if (details.length) throw validationError(details);
  req.validatedQuery = { limit, ...(before && { before }) };
  next();
}

export function validateCreateMessage(req, res, next) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError([{ field: 'body', message: 'Request body must be a JSON object' }]);
  }

  const details = Object.keys(body)
    .filter((key) => key !== 'content')
    .map((key) => ({ field: key, message: `${key} is not allowed` }));
  if (typeof body.content !== 'string' || !body.content.trim()) {
    details.push({ field: 'content', message: 'content is required and must not be empty' });
  } else if (body.content.trim().length > 2000) {
    details.push({ field: 'content', message: 'content must not exceed 2000 characters' });
  }
  if (details.length) throw validationError(details);
  req.validatedBody = { content: body.content.trim() };
  next();
}
