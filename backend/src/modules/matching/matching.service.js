import { createAuthError } from '../auth/auth.service.js';
import WorkerProfile from '../workers/worker.model.js';
import Requirement from '../requirements/requirement.model.js';
import { REQUIREMENT_STATUS } from '../requirements/requirement.constants.js';
import { scoreWorkerForJob } from './matching.scorer.js';

const matchableRequirementFields = [
  'employer', 'title', 'description', 'occupation', 'requiredSkills', 'requiredExperienceYears', 'workType',
  'workLocation.area', 'workLocation.city', 'workLocation.coordinates',
  'schedule.startAt', 'schedule.endAt', 'schedule.durationHours',
  'vacanciesTotal', 'vacanciesFilled', 'pricing.method', 'pricing.amount',
  'pricing.currency', 'pricing.unit', 'status', 'createdAt',
].join(' ');
const matchableWorkerFields = [
  'userId', 'occupation', 'skills', 'experienceYears', 'availability',
  'location.area', 'location.city', 'location.coordinates',
  'preferredRadiusKm', 'profileStatus', '_id',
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
    ...(requirement.employer?.name && {
      employer: { name: requirement.employer.name },
    }),
    title: requirement.title,
    description: requirement.description,
    occupation: requirement.occupation,
    requiredSkills: requirement.requiredSkills ?? [],
    ...(requirement.requiredExperienceYears !== undefined && {
      requiredExperienceYears: requirement.requiredExperienceYears,
    }),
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

function toRecommendedWorker(worker, match) {
  return {
    _id: String(worker._id),
    ...(worker.userId?.name && { name: worker.userId.name }),
    occupation: worker.occupation,
    skills: worker.skills ?? [],
    experienceYears: worker.experienceYears,
    location: {
      ...(worker.location?.area && { area: worker.location.area }),
      ...(worker.location?.city && { city: worker.location.city }),
    },
    match: { score: match.score, reasons: match.reasons },
  };
}

function paginateMatches(matches, { page, limit }, toResult) {
  const total = matches.length;
  const offset = (page - 1) * limit;
  return {
    data: matches.slice(offset, offset + limit).map(toResult),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

function scoreAndSortMatches(records, getProfile, getRequirement, compareTies) {
  return records
    .map((record) => ({
      record,
      match: scoreWorkerForJob(getProfile(record), getRequirement(record)),
    }))
    .sort((left, right) =>
      right.match.score - left.match.score ||
      (compareTies
        ? compareTies(left.record, right.record)
        : String(left.record._id).localeCompare(String(right.record._id))),
    );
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
  if (typeof worker.occupation !== 'string' || !worker.occupation.trim()) {
    throw createAuthError(409, 'Worker occupation is required for matching');
  }

  const requirements = await Requirement.find({
    status: REQUIREMENT_STATUS.OPEN,
    occupation: {
      $regex: new RegExp(`^${escapeRegex(worker.occupation)}$`, 'i'),
    },
    vacanciesFilled: { $exists: true },
    vacanciesTotal: { $exists: true },
    $expr: { $lt: ['$vacanciesFilled', '$vacanciesTotal'] },
  })
    .select(matchableRequirementFields)
    .populate('employer', 'name')
    .lean();

  const matches = scoreAndSortMatches(
    requirements.filter(isAvailable),
    () => worker,
    (requirement) => requirement,
    (left, right) =>
      new Date(right.createdAt ?? 0) - new Date(left.createdAt ?? 0) ||
      String(left._id).localeCompare(String(right._id)),
  );

  return paginateMatches(matches, { page, limit }, ({ record, match }) =>
    toRecommendedJob(record, match),
  );
}

export async function listMatchedWorkers(user, jobId, { page, limit }) {
  if (!user?.capabilities?.includes('employer')) {
    throw createAuthError(403, 'Employers only');
  }

  const requirement = await Requirement.findById(jobId);
  if (!requirement) throw createAuthError(404, 'Job not found');
  if (String(requirement.employer) !== String(user._id)) {
    throw createAuthError(403, 'Only the job owner can find matching workers');
  }
  if (typeof requirement.occupation !== 'string' || !requirement.occupation.trim()) {
    throw createAuthError(409, 'Job occupation is required for matching');
  }
  if (!isAvailable(requirement)) {
    throw createAuthError(409, 'Matching is available only for open jobs with vacancies');
  }

  const workers = await WorkerProfile.find({
    profileStatus: 'active',
    occupation: {
      $regex: new RegExp(`^${escapeRegex(requirement.occupation)}$`, 'i'),
    },
  })
    .select(matchableWorkerFields)
    .populate('userId', 'name')
    .lean();

  const matches = scoreAndSortMatches(
    workers,
    (worker) => worker,
    () => requirement,
  );

  return paginateMatches(matches, { page, limit }, ({ record, match }) =>
    toRecommendedWorker(record, match),
  );
}
