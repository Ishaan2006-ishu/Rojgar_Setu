import WorkerProfile from '../workers/worker.model.js';
import { createAuthError } from '../auth/auth.service.js';

/**
 * Build a Mongoose filter object from request query parameters.
 */
function buildFilter(query) {
  const filter = { profileStatus: 'active' };

  if (query.occupation) {
    filter.occupation = { $regex: query.occupation, $options: 'i' };
  }

  if (query.skills) {
    // expecting comma‑separated list
    const skills = query.skills.split(',').map(s => s.trim()).filter(Boolean);
    if (skills.length) {
      filter.skills = { $all: skills };
    }
  }

  if (query.location) {
    // expecting "city" or "area" match (case‑insensitive)
    const loc = query.location.trim();
    filter.$or = [{ 'location.city': { $regex: loc, $options: 'i' } }, { 'location.area': { $regex: loc, $options: 'i' } }];
  }

  if (query.minExperience || query.maxExperience) {
    filter.experienceYears = {};
    if (query.minExperience) filter.experienceYears.$gte = Number(query.minExperience);
    if (query.maxExperience) filter.experienceYears.$lte = Number(query.maxExperience);
  }

  if (query.availability) {
    // expecting a dayOfWeek number (0‑6) or a range "start-end"
    const val = query.availability.trim();
    if (/^[0-6]$/.test(val)) {
      filter['availability.dayOfWeek'] = Number(val);
    } else if (/^[0-6]-[0-6]$/.test(val)) {
      const [start, end] = val.split('-').map(Number);
      filter['availability.dayOfWeek'] = { $gte: start, $lte: end };
    }
  }

  return filter;
}

export async function discoverWorkers(req, res) {
  // only employers are allowed to hit this endpoint
  if (!req.user?.capabilities?.includes('employer')) {
    throw createAuthError(403, 'Employers only');
  }

  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Number(req.query.limit) || 20);
  const skip = (page - 1) * limit;

  const filter = buildFilter(req.query);

  const [total, workers] = await Promise.all([
    WorkerProfile.countDocuments(filter),
    WorkerProfile.find(filter)
      .select('-userId -__v -profileStatus -createdAt -updatedAt') // omit private fields
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);

  res.json({
    success: true,
    page,
    limit,
    total,
    workers,
  });
}

export async function getDiscoverableWorker(req, res) {
  if (!req.user?.capabilities?.includes('employer')) {
    throw createAuthError(403, 'Employers only');
  }

  const worker = await WorkerProfile.findById(req.params.id)
    .select('-userId -__v -profileStatus -createdAt -updatedAt')
    .lean();

  if (!worker) {
    throw createAuthError(404, 'Worker not found');
  }

  // ensure the profile is marked active (discoverable)
  if (worker.profileStatus !== 'active') {
    throw createAuthError(403, 'Worker profile is not discoverable');
  }

  res.json({ success: true, worker });
}
