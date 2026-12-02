import { createAuthError } from '../auth/auth.service.js';
import WorkerProfile from '../workers/worker.model.js';
import Requirement from '../requirements/requirement.model.js';
import { REQUIREMENT_STATUS } from '../requirements/requirement.constants.js';
import { scoreWorkerForJob } from './matching.scorer.js';

const matchableRequirementFields = [
  'title', 'description', 'occupation', 'requiredSkills', 'workType',
  'workLocation.area', 'workLocation.city', 'workLocation.coordinates',
  'schedule.startAt', 'schedule.endAt', 'schedule.durationHours',
  'vacanciesTotal', 'vacanciesFilled', 'pricing.method', 'pricing.amount',
  'pricing.currency', 'pricing.unit', 'status', 'createdAt',
].join(' ');

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isAvailable(requirement) {
  return requirement.status === REQUIREMENT_STATUS.OPEN &&
    Number.isFinite(requirement.vacanciesTotal) &&
    Number.isFinite(requirement.vacanciesFilled) &&
    requirement.vacanciesFilled < requirement.vacanciesTotal;
}

function toRecommendedJob(requirement, match) {
  return {
    _id: String(requirement._id),
    title: requirement.title,
    description: requirement.description,
    occupation: requirement.occupation,
    requiredSkills: requirement.requiredSkills ?? [],
    workType: requirement.workType,
    workLocation: {
      ...(requirement.workLocation?.area && { area: requirement.workLocation.area }),
      ...(requirement.workLocation?.city && { city: requirement.workLocation.city }),
    },
    schedule: requirement.schedule,
    vacanciesTotal: requirement.vacanciesTotal,
    vacanciesFilled: requirement.vacanciesFilled,
    pricing: requirement.pricing,
    status: requirement.status,
    createdAt: requirement.createdAt,
    match: { score: match.score, reasons: match.reasons },
  };
}

export async function listMatchedJobs(user, { page, limit }) {
  if (!user?.capabilities?.includes('worker')) {
    throw createAuthError(403, 'Workers only');
  }

  const worker = await WorkerProfile.findOne({ userId: user._id });
  if (!worker) throw createAuthError(404, 'Worker profile not found');
  if (worker.profileStatus !== 'active') {
    throw createAuthError(403, 'An active worker profile is required for matching');
  }

  const requirements = await Requirement.find({
    status: REQUIREMENT_STATUS.OPEN,
    occupation: { $regex: `^${escapeRegex(worker.occupation)}$`, $options: 'i' },
    vacanciesFilled: { $exists: true },
    vacanciesTotal: { $exists: true },
    $expr: { $lt: ['$vacanciesFilled', '$vacanciesTotal'] },
  })
    .select(matchableRequirementFields)
    .lean();

  const matches = requirements
    .filter(isAvailable)
    .map((requirement) => ({
      requirement,
      match: scoreWorkerForJob(worker, requirement),
    }))
    .sort((left, right) =>
      right.match.score - left.match.score ||
      new Date(right.requirement.createdAt ?? 0) - new Date(left.requirement.createdAt ?? 0) ||
      String(left.requirement._id).localeCompare(String(right.requirement._id)),
    );

  const total = matches.length;
  const offset = (page - 1) * limit;
  return {
    data: matches.slice(offset, offset + limit).map(({ requirement, match }) =>
      toRecommendedJob(requirement, match),
    ),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}
