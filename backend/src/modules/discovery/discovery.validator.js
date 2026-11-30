import mongoose from 'mongoose';
import { LIMITS, PAGINATION } from '../requirements/requirement.constants.js';
import { createAuthError } from '../auth/auth.service.js';

const allowedQueryParameters = new Set([
  'occupation',
  'skills',
  'location',
  'minExperience',
  'maxExperience',
  'availability',
  'page',
  'limit',
]);

const allowedJobQueryParameters = new Set([
  'occupation',
  'skills',
  'location',
  'minCompensation',
  'maxCompensation',
  'keyword',
  'page',
  'limit',
]);

function requireQueryString(query, field, { maxLength = 100 } = {}) {
  const value = query[field];
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.trim().length > maxLength
  ) {
    throw createAuthError(400, `${field} must be a non-empty string`);
  }
  return value.trim();
}

function parseNumber(query, field, { minimum, maximum, integer = false }) {
  if (query[field] === undefined) return undefined;
  const value = query[field];
  if (
    typeof value !== 'string' ||
    !/^(?:\d+\.?\d*|\.\d+)$/.test(value) ||
    (integer && !/^\d+$/.test(value))
  ) {
    throw createAuthError(400, `${field} must be a valid number`);
  }

  const number = Number(value);
  if (!Number.isFinite(number) || number < minimum || number > maximum) {
    throw createAuthError(
      400,
      `${field} must be between ${minimum} and ${maximum}`,
    );
  }
  return number;
}

export function validateDiscoveryQuery(req, res, next) {
  try {
    for (const field of Object.keys(req.query)) {
      if (!allowedQueryParameters.has(field)) {
        throw createAuthError(400, `Unsupported query parameter: ${field}`);
      }
    }

    const query = req.query;
    const filters = {};
    for (const field of ['occupation', 'location']) {
      if (query[field] !== undefined) {
        filters[field] = requireQueryString(query, field);
      }
    }

    if (query.skills !== undefined) {
      const skills = requireQueryString(query, 'skills', { maxLength: 500 })
        .split(',')
        .map((skill) => skill.trim());
      if (skills.length > 10 || skills.some((skill) => !skill || skill.length > 100)) {
        throw createAuthError(400, 'skills must contain up to 10 valid skills');
      }
      filters.skills = [...new Set(skills)];
    }

    filters.minExperience = parseNumber(query, 'minExperience', {
      minimum: 0,
      maximum: 100,
    });
    filters.maxExperience = parseNumber(query, 'maxExperience', {
      minimum: 0,
      maximum: 100,
    });
    if (
      filters.minExperience !== undefined &&
      filters.maxExperience !== undefined &&
      filters.minExperience > filters.maxExperience
    ) {
      throw createAuthError(400, 'minExperience cannot exceed maxExperience');
    }

    if (query.availability !== undefined) {
      const availability = requireQueryString(query, 'availability');
      const match = availability.match(/^([0-6])(?:-([0-6]))?$/);
      if (!match || (match[2] && Number(match[1]) > Number(match[2]))) {
        throw createAuthError(
          400,
          'availability must be a day from 0 to 6 or an ascending day range',
        );
      }
      filters.availability = match[2]
        ? [Number(match[1]), Number(match[2])]
        : [Number(match[1])];
    }

    filters.page = parseNumber(query, 'page', {
      minimum: 1,
      maximum: 1000000,
      integer: true,
    }) ?? 1;
    filters.limit = parseNumber(query, 'limit', {
      minimum: 1,
      maximum: 100,
      integer: true,
    }) ?? 20;

    req.discoveryFilters = filters;
    next();
  } catch (error) {
    next(error);
  }
}

export function validateWorkerId(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return next(createAuthError(400, 'Worker id is invalid'));
  }
  next();
}

export function validateJobDiscoveryQuery(req, res, next) {
  try {
    for (const field of Object.keys(req.query)) {
      if (!allowedJobQueryParameters.has(field)) {
        throw createAuthError(400, `Unsupported query parameter: ${field}`);
      }
    }

    const query = req.query;
    const filters = {};
    if (query.occupation !== undefined) {
      filters.occupation = requireQueryString(query, 'occupation', {
        maxLength: LIMITS.OCCUPATION_MAX,
      });
    }

    if (query.skills !== undefined) {
      const skills = requireQueryString(query, 'skills', {
        maxLength: LIMITS.SKILLS_MAX_COUNT * (LIMITS.SKILL_MAX + 1),
      })
        .split(',')
        .map((skill) => skill.trim());
      if (
        skills.length > LIMITS.SKILLS_MAX_COUNT ||
        skills.some((skill) => !skill || skill.length > LIMITS.SKILL_MAX)
      ) {
        throw createAuthError(
          400,
          `skills must contain up to ${LIMITS.SKILLS_MAX_COUNT} valid skills`,
        );
      }
      filters.skills = [
        ...new Map(skills.map((skill) => [skill.toLowerCase(), skill])).values(),
      ];
    }

    if (query.location !== undefined) {
      filters.location = requireQueryString(query, 'location', {
        maxLength: LIMITS.LOCATION_TEXT_MAX,
      });
    }
    if (query.keyword !== undefined) {
      filters.keyword = requireQueryString(query, 'keyword', {
        maxLength: LIMITS.TITLE_MAX,
      });
    }

    filters.minCompensation = parseNumber(query, 'minCompensation', {
      minimum: 0,
      maximum: LIMITS.AMOUNT_MAX,
    });
    filters.maxCompensation = parseNumber(query, 'maxCompensation', {
      minimum: 0,
      maximum: LIMITS.AMOUNT_MAX,
    });
    if (
      filters.minCompensation !== undefined &&
      filters.maxCompensation !== undefined &&
      filters.minCompensation > filters.maxCompensation
    ) {
      throw createAuthError(
        400,
        'minCompensation cannot exceed maxCompensation',
      );
    }

    filters.page = parseNumber(query, 'page', {
      minimum: 1,
      maximum: 1000000,
      integer: true,
    }) ?? PAGINATION.DEFAULT_PAGE;
    filters.limit = parseNumber(query, 'limit', {
      minimum: 1,
      maximum: PAGINATION.MAX_LIMIT,
      integer: true,
    }) ?? PAGINATION.DEFAULT_LIMIT;

    req.jobDiscoveryFilters = filters;
    next();
  } catch (error) {
    next(error);
  }
}

export function validateJobId(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return next(createAuthError(400, 'Job id is invalid'));
  }
  next();
}
