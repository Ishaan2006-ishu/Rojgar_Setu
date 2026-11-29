import mongoose from 'mongoose';
import {
  EMPLOYER_CAPABILITY,
  PRICING_METHOD,
  REQUIREMENT_STATUS,
} from './requirement.constants.js';
import {
  conflictError,
  forbiddenError,
  fromMongooseValidationError,
  notFoundError,
  validationError,
} from './requirement.errors.js';
import Requirement from './requirement.model.js';

// Business rules for requirements. Inputs are already shape-validated by
// requirement.validator.js. This layer never touches req/res.

const NEWEST_FIRST = { createdAt: -1, _id: -1 };

function hasEmployerCapability(user) {
  return Array.isArray(user?.capabilities) && user.capabilities.includes(EMPLOYER_CAPABILITY);
}

export function assertEmployer(user) {
  // Capabilities are server-managed (set when an EmployerProfile is created)
  // and reloaded from the database on every authenticated request.
  if (!hasEmployerCapability(user)) {
    throw forbiddenError('Employer capability is required for this action');
  }
}

const isOwner = (requirement, user) =>
  Boolean(user) && String(requirement.employer) === String(user._id);

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Shallow-merges a partial nested object onto the stored one. A null value in
// the patch clears that key.
function mergeNested(current, patch) {
  const merged = { ...(current ?? {}) };
  for (const [key, value] of Object.entries(patch ?? {})) {
    if (value === null) delete merged[key];
    else merged[key] = value;
  }
  return merged;
}

function plain(subdocument) {
  if (!subdocument) return undefined;
  return typeof subdocument.toObject === 'function' ? subdocument.toObject() : { ...subdocument };
}

function assertBusinessRules(requirement, { now, checkStartInFuture }) {
  const details = [];
  const { pricing, schedule } = requirement;

  if (pricing.method === PRICING_METHOD.FIXED && !(pricing.amount > 0)) {
    details.push({ field: 'pricing.amount', message: 'A fixed price requires an amount greater than 0' });
  }
  if (pricing.method === PRICING_METHOD.OPEN_TO_OFFERS && pricing.amount != null) {
    details.push({ field: 'pricing.amount', message: 'open_to_offers pricing must not include an amount' });
  }

  if (checkStartInFuture && schedule.startAt < now) {
    details.push({ field: 'schedule.startAt', message: 'schedule.startAt must not be in the past' });
  }
  if (schedule.endAt && schedule.endAt <= schedule.startAt) {
    details.push({ field: 'schedule.endAt', message: 'schedule.endAt must be after schedule.startAt' });
  }

  if (details.length) {
    throw validationError(details);
  }
}

async function withSchemaValidation(operation) {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof mongoose.Error.ValidationError) {
      throw fromMongooseValidationError(error);
    }
    throw error;
  }
}

async function paginate(filter, { page, limit }) {
  const [items, total] = await Promise.all([
    Requirement.find(filter)
      .sort(NEWEST_FIRST)
      .skip((page - 1) * limit)
      .limit(limit),
    Requirement.countDocuments(filter),
  ]);
  return {
    items,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

async function loadOwnedOpenRequirement(user, requirementId) {
  assertEmployer(user);
  const requirement = await Requirement.findById(requirementId);
  if (!requirement) {
    throw notFoundError();
  }
  if (!isOwner(requirement, user)) {
    throw forbiddenError('Only the requirement owner can modify this requirement');
  }
  if (requirement.status === REQUIREMENT_STATUS.CLOSED) {
    throw conflictError('Requirement is closed and can no longer be modified');
  }
  return requirement;
}

export async function createRequirement(user, input, { now = new Date() } = {}) {
  assertEmployer(user);

  const pricing = { ...input.pricing };
  if (pricing.amount === null) delete pricing.amount;
  const candidate = {
    ...input,
    workLocation: mergeNested({}, input.workLocation),
    schedule: mergeNested({}, input.schedule),
    pricing,
  };
  assertBusinessRules(candidate, { now, checkStartInFuture: true });

  return withSchemaValidation(() =>
    Requirement.create({
      ...candidate,
      employer: user._id,
      vacanciesFilled: 0,
      status: REQUIREMENT_STATUS.OPEN,
    }),
  );
}

export function listOpenRequirements({ page, limit, occupation, pricingMethod }) {
  const filter = { status: REQUIREMENT_STATUS.OPEN };
  if (occupation) {
    filter.occupation = new RegExp(`^${escapeRegex(occupation)}$`, 'i');
  }
  if (pricingMethod) {
    filter['pricing.method'] = pricingMethod;
  }
  return paginate(filter, { page, limit });
}

export function listEmployerRequirements(user, { page, limit, status }) {
  assertEmployer(user);
  const filter = { employer: user._id };
  if (status) {
    filter.status = status;
  }
  return paginate(filter, { page, limit });
}

export async function getRequirementById(user, requirementId) {
  const requirement = await Requirement.findById(requirementId);
  // Closed requirements stay visible to their owner only.
  if (
    !requirement ||
    (requirement.status !== REQUIREMENT_STATUS.OPEN && !isOwner(requirement, user))
  ) {
    throw notFoundError();
  }
  return requirement;
}

export async function updateRequirement(user, requirementId, changes, { now = new Date() } = {}) {
  const current = await loadOwnedOpenRequirement(user, requirementId);

  const update = { ...changes };
  if (changes.workLocation) {
    update.workLocation = mergeNested(plain(current.workLocation), changes.workLocation);
  }
  if (changes.schedule) {
    update.schedule = mergeNested(plain(current.schedule), changes.schedule);
  }
  if (changes.pricing) {
    const pricing = mergeNested(plain(current.pricing), changes.pricing);
    // Switching to open_to_offers drops a stale amount unless one is sent
    // explicitly (which is then rejected by the pricing rules).
    if (
      changes.pricing.method === PRICING_METHOD.OPEN_TO_OFFERS &&
      !Object.hasOwn(changes.pricing, 'amount')
    ) {
      delete pricing.amount;
    }
    update.pricing = pricing;
  }

  const vacanciesTotal = update.vacanciesTotal ?? current.vacanciesTotal;
  if (vacanciesTotal < current.vacanciesFilled) {
    throw conflictError('vacanciesTotal cannot be lower than vacanciesFilled', [
      {
        field: 'vacanciesTotal',
        message: `vacanciesTotal must be at least ${current.vacanciesFilled} (already filled)`,
      },
    ]);
  }

  const merged = {
    pricing: update.pricing ?? plain(current.pricing),
    schedule: update.schedule ?? plain(current.schedule),
  };
  // Only a changed start time has to be in the future; an existing posting
  // whose start has passed can still have other fields corrected.
  assertBusinessRules(merged, { now, checkStartInFuture: Boolean(changes.schedule?.startAt) });

  const candidate = Requirement.hydrate(current.toObject());
  candidate.set(update);
  await withSchemaValidation(() => candidate.validate());

  // Guard against a concurrent close or fill between the read and the write.
  const saved = await Requirement.findOneAndUpdate(
    {
      _id: current._id,
      employer: user._id,
      status: REQUIREMENT_STATUS.OPEN,
      vacanciesFilled: { $lte: vacanciesTotal },
    },
    { $set: update },
    { new: true },
  );
  if (!saved) {
    throw conflictError('Requirement changed while updating; reload and try again');
  }
  return saved;
}

export async function closeRequirement(user, requirementId, { reason } = {}, { now = new Date() } = {}) {
  await loadOwnedOpenRequirement(user, requirementId);

  const set = { status: REQUIREMENT_STATUS.CLOSED, closedAt: now };
  if (reason) set.closeReason = reason;

  const closed = await Requirement.findOneAndUpdate(
    { _id: requirementId, employer: user._id, status: REQUIREMENT_STATUS.OPEN },
    { $set: set },
    { new: true },
  );
  if (!closed) {
    throw conflictError('Requirement is already closed');
  }
  return closed;
}
