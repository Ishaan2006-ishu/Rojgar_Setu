// Local to the requirements module: the repo has no shared error classes yet.
// The shared errorHandler reads `statusCode`, `code` and `details`.

export const ERROR_CODE = Object.freeze({
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
});

export class RequirementError extends Error {
  constructor(statusCode, code, message, details) {
    super(message);
    this.name = 'RequirementError';
    this.statusCode = statusCode;
    this.code = code;
    if (details?.length) {
      this.details = details;
    }
  }
}

export const validationError = (details, message = 'Request validation failed') =>
  new RequirementError(400, ERROR_CODE.VALIDATION_ERROR, message, details);

export const forbiddenError = (message) =>
  new RequirementError(403, ERROR_CODE.FORBIDDEN, message);

export const notFoundError = (message = 'Requirement not found') =>
  new RequirementError(404, ERROR_CODE.NOT_FOUND, message);

export const conflictError = (message, details) =>
  new RequirementError(409, ERROR_CODE.CONFLICT, message, details);

export function fromMongooseValidationError(error) {
  const details = Object.values(error.errors ?? {}).map((item) => ({
    field: item.path,
    message: item.message,
  }));
  return validationError(details);
}
