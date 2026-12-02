export const INVITATION_STATUS = Object.freeze({
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
});

export const INVITATION_STATUSES = Object.values(INVITATION_STATUS);
export const INVITATION_DECISIONS = Object.freeze([
  INVITATION_STATUS.ACCEPTED,
  INVITATION_STATUS.REJECTED,
]);

export const INVITATION_PAGINATION = Object.freeze({
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 50,
});

export const INVITATION_MESSAGE_MAX = 500;
