export const REQUIREMENT_STATUS = Object.freeze({
  OPEN: 'open',
  CLOSED: 'closed',
});

export const PRICING_METHOD = Object.freeze({
  FIXED: 'fixed',
  OPEN_TO_OFFERS: 'open_to_offers',
  NEGOTIABLE: 'negotiable',
});

export const PRICING_UNIT = Object.freeze({
  PER_JOB: 'per_job',
  PER_HOUR: 'per_hour',
  PER_DAY: 'per_day',
});

export const REQUIREMENT_STATUSES = Object.values(REQUIREMENT_STATUS);
export const PRICING_METHODS = Object.values(PRICING_METHOD);
export const PRICING_UNITS = Object.values(PRICING_UNIT);

export const DEFAULT_CURRENCY = 'INR';
export const EMPLOYER_CAPABILITY = 'employer';

export const LIMITS = Object.freeze({
  TITLE_MIN: 3,
  TITLE_MAX: 120,
  DESCRIPTION_MAX: 2000,
  OCCUPATION_MAX: 80,
  SKILL_MAX: 50,
  SKILLS_MAX_COUNT: 20,
  LOCATION_TEXT_MAX: 200,
  CLOSE_REASON_MAX: 300,
  VACANCIES_MAX: 1000,
  DURATION_HOURS_MAX: 720,
  AMOUNT_MAX: 10_000_000,
});

export const PAGINATION = Object.freeze({
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 50,
});
