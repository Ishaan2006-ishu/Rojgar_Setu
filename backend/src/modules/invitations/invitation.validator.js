import mongoose from 'mongoose';
import {
  INVITATION_DECISIONS,
  INVITATION_MESSAGE_MAX,
  INVITATION_PAGINATION,
  INVITATION_STATUSES,
} from './invitation.constants.js';
import { validationError } from './invitation.errors.js';

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

function assertObjectId(value, field) {
  if (!mongoose.isValidObjectId(value) || !/^[a-f\d]{24}$/i.test(value)) {
    throw validationError([{ field, message: `${field} must be a valid id` }]);
  }
}

export function validateInvitationId(req, res, next) {
  assertObjectId(req.params.id, 'id');
  next();
}

export function validateCreateInvitation(req, res, next) {
  const body = req.body;
  if (!isPlainObject(body)) {
    throw validationError([{ field: 'body', message: 'Request body must be a JSON object' }]);
  }

  const details = [];
  const workerProfileId = body.workerProfileId;
  if (
    typeof workerProfileId !== 'string' ||
    !mongoose.isValidObjectId(workerProfileId) ||
    !/^[a-f\d]{24}$/i.test(workerProfileId)
  ) {
    details.push({ field: 'workerProfileId', message: 'workerProfileId must be a valid id' });
  }

  let message;
  if (body.message !== undefined && body.message !== null) {
    if (typeof body.message !== 'string') {
      details.push({ field: 'message', message: 'message must be a string' });
    } else {
      message = body.message.trim();
      if (message.length > INVITATION_MESSAGE_MAX) {
        details.push({
          field: 'message',
          message: `message must be ${INVITATION_MESSAGE_MAX} characters or fewer`,
        });
      } else if (!message) {
        details.push({ field: 'message', message: 'message must not be empty' });
      }
    }
  }

  if (details.length) throw validationError(details);
  req.validatedBody = {
    workerProfileId,
    ...(message !== undefined && { message }),
  };
  next();
}

export function validateInvitationResponse(req, res, next) {
  const body = req.body;
  if (!isPlainObject(body) || !INVITATION_DECISIONS.includes(body.decision)) {
    throw validationError([
      {
        field: 'decision',
        message: `decision must be one of: ${INVITATION_DECISIONS.join(', ')}`,
      },
    ]);
  }
  req.validatedBody = { decision: body.decision };
  next();
}

export function validateInvitationPagination(req, res, next) {
  const { page, limit, status } = req.query ?? {};
  const details = [];
  const readPositiveInt = (value, field, fallback) => {
    if (value === undefined) return fallback;
    if (typeof value !== 'string' || !/^\d+$/.test(value) || Number(value) < 1) {
      details.push({ field, message: `${field} must be a positive integer` });
      return fallback;
    }
    return Number(value);
  };

  const parsedPage = readPositiveInt(page, 'page', INVITATION_PAGINATION.DEFAULT_PAGE);
  const parsedLimit = readPositiveInt(limit, 'limit', INVITATION_PAGINATION.DEFAULT_LIMIT);
  if (status !== undefined && !INVITATION_STATUSES.includes(status)) {
    details.push({
      field: 'status',
      message: `status must be one of: ${INVITATION_STATUSES.join(', ')}`,
    });
  }
  if (details.length) throw validationError(details);

  req.validatedQuery = {
    page: parsedPage,
    limit: Math.min(parsedLimit, INVITATION_PAGINATION.MAX_LIMIT),
    ...(status && { status }),
  };
  next();
}
