export class InvitationError extends Error {
  constructor(statusCode, code, message, details) {
    super(message);
    this.name = 'InvitationError';
    this.statusCode = statusCode;
    this.code = code;
    if (details?.length) this.details = details;
  }
}

export const validationError = (details, message = 'Request validation failed') =>
  new InvitationError(400, 'VALIDATION_ERROR', message, details);

export const forbiddenError = (message) =>
  new InvitationError(403, 'FORBIDDEN', message);

export const notFoundError = (message = 'Invitation not found') =>
  new InvitationError(404, 'NOT_FOUND', message);

export const conflictError = (message) =>
  new InvitationError(409, 'CONFLICT', message);

export function fromMongooseValidationError(error) {
  const details = Object.values(error.errors ?? {}).map((item) => ({
    field: item.path,
    message: item.message,
  }));
  return validationError(details);
}
