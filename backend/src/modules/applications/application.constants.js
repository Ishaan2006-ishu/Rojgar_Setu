export const APPLICATION_STATUS = Object.freeze({
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  REJECTED: 'rejected',
  WITHDRAWN: 'withdrawn',
});

export const APPLICATION_STATUSES = Object.values(APPLICATION_STATUS);

// Statuses an employer may set through PATCH /api/applications/:id/status.
export const REVIEW_STATUSES = Object.freeze([
  APPLICATION_STATUS.ACCEPTED,
  APPLICATION_STATUS.REJECTED,
]);

// Accepted, rejected and withdrawn are terminal.
export const ALLOWED_TRANSITIONS = Object.freeze({
  [APPLICATION_STATUS.PENDING]: Object.freeze([
    APPLICATION_STATUS.ACCEPTED,
    APPLICATION_STATUS.REJECTED,
    APPLICATION_STATUS.WITHDRAWN,
  ]),
  [APPLICATION_STATUS.ACCEPTED]: Object.freeze([]),
  [APPLICATION_STATUS.REJECTED]: Object.freeze([]),
  [APPLICATION_STATUS.WITHDRAWN]: Object.freeze([]),
});

export const canTransition = (from, to) => Boolean(ALLOWED_TRANSITIONS[from]?.includes(to));

export const MESSAGE_MAX = 1000;
