import { PRICING_METHOD, REQUIREMENT_STATUS } from '../requirements/requirement.constants.js';
import {
  conflictError,
  forbiddenError,
  notFoundError,
  validationError,
} from '../requirements/requirement.errors.js';
import Requirement from '../requirements/requirement.model.js';
import { assertEmployer } from '../requirements/requirement.service.js';
import WorkerProfile from '../workers/worker.model.js';
import { APPLICATION_STATUS, canTransition } from './application.constants.js';
import Application from './application.model.js';
import { ensureConversationForAcceptedApplication } from '../conversations/conversation.service.js';

// Business rules for applications. Inputs are already shape-validated by
// application.validator.js. This layer never touches req/res.

const NEWEST_FIRST = { createdAt: -1, _id: -1 };

// What each side may see of the other. Keep these as allow-lists.
const REQUIREMENT_SUMMARY_FIELDS = 'title status pricing schedule';
const WORKER_SUMMARY_FIELDS =
  'occupation skills experienceYears expectedCompensation availability location.area location.city bio userId';

const isSameId = (left, right) => String(left) === String(right);

// A requirement has no "filled" status, so fullness is derived from the counts.
const isFull = (requirement) => requirement.vacanciesFilled >= requirement.vacanciesTotal;

function assertAcceptingWorkers(requirement) {
  if (requirement.status !== REQUIREMENT_STATUS.OPEN) {
    throw conflictError('Requirement is closed');
  }
  if (isFull(requirement)) {
    throw conflictError('All vacancies for this requirement are filled');
  }
}

export async function getWorkerProfileForUser(user) {
  const profile = await WorkerProfile.findOne({ userId: user._id }).select('_id');
  if (!profile) {
    throw forbiddenError('A worker profile is required for this action');
  }
  return profile;
}

async function loadOwnedRequirement(user, requirementId) {
  const requirement = await Requirement.findById(requirementId);
  if (!requirement) {
    throw notFoundError();
  }
  if (!isSameId(requirement.employer, user._id)) {
    throw forbiddenError('Only the requirement owner can manage its applications');
  }
  return requirement;
}

async function loadApplication(applicationId) {
  const application = await Application.findById(applicationId);
  if (!application) {
    throw notFoundError('Application not found');
  }
  return application;
}

// Returns the offer to store, or undefined when there is none.
function resolveOffer(pricing, offer) {
  if (pricing.method === PRICING_METHOD.FIXED && offer) {
    throw validationError([
      { field: 'offer', message: 'offer is not allowed for fixed-price requirements' },
    ]);
  }
  if (pricing.method === PRICING_METHOD.OPEN_TO_OFFERS && !offer) {
    throw validationError([
      { field: 'offer', message: 'offer is required for open_to_offers requirements' },
    ]);
  }
  // Currency and unit default to the ones the requirement was posted with.
  return offer && { currency: pricing.currency, unit: pricing.unit, ...offer };
}

export async function applyToRequirement(user, worker, requirementId, { message, offer }) {
  const requirement = await Requirement.findById(requirementId);
  if (!requirement) {
    throw notFoundError();
  }
  if (isSameId(requirement.employer, user._id)) {
    throw forbiddenError('You cannot apply to your own requirement');
  }
  assertAcceptingWorkers(requirement);
  const resolvedOffer = resolveOffer(requirement.pricing, offer);

  try {
    return await Application.create({
      requirement: requirement._id,
      worker: worker._id,
      message,
      offer: resolvedOffer,
    });
  } catch (error) {
    // Raised by the unique { requirement, worker } index, so it also covers
    // two concurrent requests.
    if (error.code === 11000) {
      throw conflictError('You have already applied to this requirement');
    }
    throw error;
  }
}

async function paginate(filter, { page, limit }, population) {
  const [items, total] = await Promise.all([
    Application.find(filter)
      .sort(NEWEST_FIRST)
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(population)
      // lean() stops Mongoose adding defaults to the partial populated documents.
      .lean(),
    Application.countDocuments(filter),
  ]);
  return {
    items,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export function listWorkerApplications(worker, { page, limit, status }) {
  const filter = { worker: worker._id, ...(status && { status }) };
  return paginate(filter, { page, limit }, {
    path: 'requirement',
    select: REQUIREMENT_SUMMARY_FIELDS,
  });
}

export async function listRequirementApplications(user, requirementId, { page, limit, status }) {
  assertEmployer(user);
  const requirement = await loadOwnedRequirement(user, requirementId);
  const filter = { requirement: requirement._id, ...(status && { status }) };
  return paginate(filter, { page, limit }, {
    path: 'worker',
    select: WORKER_SUMMARY_FIELDS,
    populate: { path: 'userId', select: 'name' },
  });
}

async function transitionApplication(application, changes) {
  if (!canTransition(application.status, changes.status)) {
    throw conflictError(`An application cannot move from ${application.status} to ${changes.status}`);
  }
  // Every transition starts at pending. Matching on it in the write stops
  // concurrent withdraw, accept and reject requests overwriting each other.
  const updated = await Application.findOneAndUpdate(
    { _id: application._id, status: APPLICATION_STATUS.PENDING },
    { $set: changes },
    { new: true },
  );
  if (!updated) {
    throw conflictError('Application is no longer pending');
  }
  return updated;
}

export async function withdrawApplication(worker, applicationId, { now = new Date() } = {}) {
  const application = await loadApplication(applicationId);
  if (!isSameId(application.worker, worker._id)) {
    throw forbiddenError('Only the applicant can withdraw this application');
  }
  return transitionApplication(application, {
    status: APPLICATION_STATUS.WITHDRAWN,
    withdrawnAt: now,
  });
}

// Takes one vacancy in a single conditional write. Returns null when the
// requirement is closed or full.
function claimVacancy(requirementId) {
  return Requirement.findOneAndUpdate(
    {
      _id: requirementId,
      status: REQUIREMENT_STATUS.OPEN,
      $expr: { $lt: ['$vacanciesFilled', '$vacanciesTotal'] },
    },
    { $inc: { vacanciesFilled: 1 } },
    { new: true },
  );
}

function revertAcceptance(applicationId) {
  return Application.updateOne(
    { _id: applicationId, status: APPLICATION_STATUS.ACCEPTED },
    {
      $set: { status: APPLICATION_STATUS.PENDING },
      $unset: { reviewedAt: 1, reviewedBy: 1 },
    },
  );
}

// The repo does not use transactions, so a failed vacancy claim is compensated
// by putting the application back to pending.
async function acceptApplication(application, review) {
  const accepted = await transitionApplication(application, review);

  let claimed;
  try {
    claimed = await claimVacancy(accepted.requirement);
  } catch (error) {
    await revertAcceptance(accepted._id);
    throw error;
  }

  if (!claimed) {
    await revertAcceptance(accepted._id);
    // This read only picks the error message; the claim above made the decision.
    const requirement = await Requirement.findById(accepted.requirement);
    if (requirement) assertAcceptingWorkers(requirement);
    throw conflictError('Could not claim a vacancy for this requirement; try again');
  }

  await ensureConversationForAcceptedApplication(accepted);
  return accepted;
}

export async function reviewApplication(user, applicationId, status, { now = new Date() } = {}) {
  assertEmployer(user);
  const application = await loadApplication(applicationId);
  await loadOwnedRequirement(user, application.requirement);

  const review = { status, reviewedAt: now, reviewedBy: user._id };
  return status === APPLICATION_STATUS.ACCEPTED
    ? acceptApplication(application, review)
    : transitionApplication(application, review);
}
