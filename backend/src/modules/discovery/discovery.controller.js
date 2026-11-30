import WorkerProfile from '../workers/worker.model.js';
import { createAuthError } from '../auth/auth.service.js';
import {
  getDiscoverableJob as findDiscoverableJob,
  listDiscoverableJobs,
} from './jobDiscovery.service.js';

const publicWorkerFields =
  'occupation skills experienceYears expectedCompensation availability location.area location.city bio';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toPublicWorker(worker) {
  return {
    _id: worker._id,
    occupation: worker.occupation,
    skills: worker.skills,
    experienceYears: worker.experienceYears,
    expectedCompensation: worker.expectedCompensation,
    availability: worker.availability,
    location: {
      ...(worker.location?.area && { area: worker.location.area }),
      ...(worker.location?.city && { city: worker.location.city }),
    },
    ...(worker.bio && { bio: worker.bio }),
  };
}

function buildFilter(filters) {
  const filter = { profileStatus: 'active' };

  if (filters.occupation) {
    filter.occupation = {
      $regex: escapeRegex(filters.occupation),
      $options: 'i',
    };
  }

  if (filters.skills) {
    filter.skills = {
      $all: filters.skills.map((skill) => new RegExp(`^${escapeRegex(skill)}$`, 'i')),
    };
  }

  if (filters.location) {
    const location = {
      $regex: escapeRegex(filters.location),
      $options: 'i',
    };
    filter.$or = [
      { 'location.city': location },
      { 'location.area': location },
    ];
  }

  if (
    filters.minExperience !== undefined ||
    filters.maxExperience !== undefined
  ) {
    filter.experienceYears = {};
    if (filters.minExperience !== undefined) {
      filter.experienceYears.$gte = filters.minExperience;
    }
    if (filters.maxExperience !== undefined) {
      filter.experienceYears.$lte = filters.maxExperience;
    }
  }

  if (filters.availability) {
    filter.availability =
      filters.availability.length === 1
        ? { $elemMatch: { dayOfWeek: filters.availability[0] } }
        : {
            $elemMatch: {
              dayOfWeek: {
                $gte: filters.availability[0],
                $lte: filters.availability[1],
              },
            },
          };
  }

  return filter;
}

export async function discoverWorkers(req, res) {
  if (!req.user?.capabilities?.includes('employer')) {
    throw createAuthError(403, 'Employers only');
  }

  const { page, limit } = req.discoveryFilters;
  const skip = (page - 1) * limit;

  const filter = buildFilter(req.discoveryFilters);

  const [total, workers] = await Promise.all([
    WorkerProfile.countDocuments(filter),
    WorkerProfile.find(filter)
      .select(publicWorkerFields)
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);

  res.json({
    success: true,
    page,
    limit,
    total,
    workers: workers.map(toPublicWorker),
  });
}

export async function getDiscoverableWorker(req, res) {
  if (!req.user?.capabilities?.includes('employer')) {
    throw createAuthError(403, 'Employers only');
  }

  const worker = await WorkerProfile.findOne({
    _id: req.params.id,
    profileStatus: 'active',
  })
    .select(publicWorkerFields)
    .lean();

  if (!worker) {
    throw createAuthError(404, 'Worker not found');
  }

  res.json({ success: true, worker: toPublicWorker(worker) });
}

function assertWorker(req) {
  if (!req.user?.capabilities?.includes('worker')) {
    throw createAuthError(403, 'Workers only');
  }
}

export async function discoverJobs(req, res) {
  assertWorker(req);
  const result = await listDiscoverableJobs(req.jobDiscoveryFilters);
  res.json({ success: true, ...result });
}

export async function getDiscoverableJob(req, res) {
  assertWorker(req);
  const job = await findDiscoverableJob(req.params.id);
  if (!job) {
    throw createAuthError(404, 'Job not found');
  }

  res.json({ success: true, data: job });
}
