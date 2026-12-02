import mongoose from 'mongoose';
import Application from '../applications/application.model.js';
import {
  conflictError,
  forbiddenError,
  fromMongooseValidationError,
  notFoundError,
  validationError,
} from '../requirements/requirement.errors.js';
import { PAGINATION } from '../requirements/requirement.constants.js';
import Requirement from '../requirements/requirement.model.js';
import Invitation from '../invitations/invitation.model.js';
import '../users/user.model.js';
import WorkerProfile from '../workers/worker.model.js';
import Hiring from './hiring.model.js';
import { VALID_STATUS_TRANSITIONS } from './hiring.validation.js';
import {
  initializeNegotiationOffer,
  respondToOffer,
} from '../negotiations/negotiation.service.js';
import {
  associateApplicationConversationWithHiring,
  ensureConversationForAcceptedHiring,
} from '../conversations/conversation.service.js';

const NEWEST_FIRST = { createdAt: -1, _id: -1 };
const DUPLICATE_HIRING_STATUSES = ['Pending', 'Accepted', 'Active'];
const WORKER_SUMMARY_FIELDS =
  'userId occupation skills experienceYears expectedCompensation availability location.area location.city bio';
const REQUIREMENT_SUMMARY_FIELDS =
  'title description occupation requiredSkills workType workLocation schedule pricing status';
const HIRING_POPULATION = [
  { path: 'employerId', select: 'name' },
  {
    path: 'workerId',
    select: WORKER_SUMMARY_FIELDS,
    populate: { path: 'userId', select: 'name' },
  },
  { path: 'jobId', select: REQUIREMENT_SUMMARY_FIELDS },
  { path: 'applicationId', select: 'status message offer createdAt updatedAt' },
  { path: 'invitationId', select: 'status message expiresAt createdAt updatedAt' },
];

const isSameId = (left, right) => String(left) === String(right);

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

async function getWorkerProfileForUser(workerUserId) {
  const profile = await WorkerProfile.findOne({ userId: workerUserId }).select('_id');
  if (!profile) {
    throw forbiddenError('A worker profile is required for this action');
  }
  return profile;
}

async function loadSourceRequirement(requirementId) {
  const requirement = await Requirement.findById(requirementId).select('_id employer');
  if (!requirement) throw notFoundError('Requirement not found');
  return requirement;
}

function assertWorkerMatches(sourceWorkerId, workerId, sourceName) {
  if (!isSameId(sourceWorkerId, workerId)) {
    throw validationError([
      { field: 'workerId', message: `workerId must match the linked ${sourceName}` },
    ]);
  }
}

async function verifyApplication(employerUserId, workerId, applicationId) {
  const application = await Application.findById(applicationId);
  if (!application) throw notFoundError('Application not found');

  const requirement = await loadSourceRequirement(application.requirement);
  if (!isSameId(requirement.employer, employerUserId)) {
    throw forbiddenError('Only the requirement owner can create a hiring from this application');
  }
  if (application.status !== 'accepted') {
    throw conflictError('The application must be accepted before creating a hiring agreement');
  }
  assertWorkerMatches(application.worker, workerId, 'application');

  return { requirementId: requirement._id };
}

async function verifyInvitation(employerUserId, workerId, invitationId) {
  const invitation = await Invitation.findById(invitationId);
  if (!invitation) throw notFoundError('Invitation not found');

  const requirement = await loadSourceRequirement(invitation.requirement);
  if (
    !isSameId(invitation.employer, employerUserId)
    || !isSameId(requirement.employer, employerUserId)
  ) {
    throw forbiddenError('Only the invitation owner can create a hiring from this invitation');
  }
  if (invitation.status !== 'accepted') {
    throw conflictError('The invitation must be accepted before creating a hiring agreement');
  }
  assertWorkerMatches(invitation.workerProfile, workerId, 'invitation');

  return { requirementId: requirement._id };
}

async function populateHiring(hiring) {
  return hiring.populate(HIRING_POPULATION);
}

async function paginate(filter, { page, limit }) {
  const [items, total] = await Promise.all([
    Hiring.find(filter)
      .sort(NEWEST_FIRST)
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(HIRING_POPULATION)
      .lean(),
    Hiring.countDocuments(filter),
  ]);
  return {
    items,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

function readPagination(filters = {}) {
  return {
    page: filters.page ?? PAGINATION.DEFAULT_PAGE,
    limit: filters.limit ?? PAGINATION.DEFAULT_LIMIT,
  };
}

export async function createHiring(employerUserId, payload) {
  if (!payload.applicationId && !payload.invitationId) {
    throw validationError([
      { field: 'applicationId', message: 'At least one agreement reference is required' },
    ]);
  }

  const sourceRequirements = [];
  if (payload.applicationId) {
    sourceRequirements.push(
      await verifyApplication(employerUserId, payload.workerId, payload.applicationId),
    );
  }
  if (payload.invitationId) {
    sourceRequirements.push(
      await verifyInvitation(employerUserId, payload.workerId, payload.invitationId),
    );
  }

  const sourceRequirementId = sourceRequirements[0]?.requirementId;
  if (
    sourceRequirements.some(
      ({ requirementId }) => !isSameId(requirementId, sourceRequirementId),
    )
  ) {
    throw validationError([
      { field: 'applicationId', message: 'The application and invitation must reference the same requirement' },
    ]);
  }
  if (
    payload.jobId
    && sourceRequirementId
    && !isSameId(payload.jobId, sourceRequirementId)
  ) {
    throw validationError([
      { field: 'jobId', message: 'jobId must match the linked application or invitation' },
    ]);
  }

  const workerProfile = await WorkerProfile.findById(payload.workerId).select('_id');
  if (!workerProfile) throw notFoundError('Worker profile not found');

  const jobId = payload.jobId ?? sourceRequirementId;
  const duplicateSourceConditions = [
    ...(payload.applicationId ? [{ applicationId: payload.applicationId }] : []),
    ...(payload.invitationId ? [{ invitationId: payload.invitationId }] : []),
  ];
  const duplicate = await Hiring.findOne({
    status: { $in: DUPLICATE_HIRING_STATUSES },
    $or: duplicateSourceConditions,
  }).select('_id');
  if (duplicate) {
    throw conflictError('An active, pending, or accepted hiring already exists for this agreement');
  }

  try {
    const hiring = await withSchemaValidation(() =>
      Hiring.create({
        ...payload,
        employerId: employerUserId,
        workerId: workerProfile._id,
        jobId: jobId ?? null,
        status: 'Pending',
      }),
    );
    await associateApplicationConversationWithHiring(hiring);
    await initializeNegotiationOffer(hiring);
    return populateHiring(hiring);
  } catch (error) {
    if (error.code === 11000) {
      throw conflictError('An active or pending hiring agreement already exists for this worker and job');
    }
    throw error;
  }
}

export function getEmployerHirings(employerUserId, filters = {}) {
  const { page, limit } = readPagination(filters);
  const filter = {
    employerId: employerUserId,
    ...(filters.status && { status: filters.status }),
  };
  return paginate(filter, { page, limit });
}

export async function getWorkerHirings(workerUserId, filters = {}) {
  const workerProfile = await getWorkerProfileForUser(workerUserId);
  const { page, limit } = readPagination(filters);
  const filter = {
    workerId: workerProfile._id,
    ...(filters.status && { status: filters.status }),
  };
  return paginate(filter, { page, limit });
}

export async function getHiringById(hiringId, userId) {
  const hiring = await Hiring.findById(hiringId);
  if (!hiring) throw notFoundError('Hiring not found');
  const isEmployer = isSameId(hiring.employerId, userId);
  if (!isEmployer) {
    const workerProfile = await WorkerProfile.findOne({ userId }).select('_id');
    if (!isSameId(hiring.workerId, workerProfile?._id)) {
      throw forbiddenError('You are not authorized to view this hiring');
    }
  }
  return populateHiring(hiring);
}

export async function respondToHiring(hiringId, workerUserId, decision) {
  const normalizedDecision = {
    accept: 'Accepted',
    reject: 'Rejected',
    Accepted: 'Accepted',
    Rejected: 'Rejected',
  }[decision];
  if (!normalizedDecision) {
    throw validationError([
      { field: 'decision', message: 'decision must be Accepted or Rejected' },
    ]);
  }

  const workerProfile = await getWorkerProfileForUser(workerUserId);
  const hiring = await Hiring.findById(hiringId);
  if (!hiring) throw notFoundError('Hiring not found');
  if (!isSameId(hiring.workerId, workerProfile._id)) {
    throw forbiddenError('Only the target worker can respond to this hiring');
  }
  if (hiring.currentOfferId) {
    await respondToOffer(hiring.currentOfferId, workerUserId, normalizedDecision);
    return populateHiring(await Hiring.findById(hiring._id));
  }
  if (hiring.status !== 'Pending') {
    throw conflictError(`A hiring can only be answered while Pending; it is ${hiring.status}`);
  }

  const updated = await Hiring.findOneAndUpdate(
    { _id: hiring._id, workerId: workerProfile._id, status: 'Pending' },
    { $set: { status: normalizedDecision } },
    { new: true, runValidators: true },
  );
  if (!updated) throw conflictError('Hiring is no longer pending');
  if (normalizedDecision === 'Accepted') {
    await ensureConversationForAcceptedHiring(updated);
  }
  return populateHiring(updated);
}

export async function updateHiringStatus(hiringId, userId, nextStatus) {
  const hiring = await Hiring.findById(hiringId);
  if (!hiring) throw notFoundError('Hiring not found');

  const isEmployer = isSameId(hiring.employerId, userId);
  let isWorker = false;
  if (!isEmployer) {
    const workerProfile = await WorkerProfile.findOne({ userId }).select('_id');
    isWorker = isSameId(hiring.workerId, workerProfile?._id);
  }
  if (!isEmployer && !isWorker) {
    throw forbiddenError('You are not authorized to update this hiring');
  }

  const roleAllowedStatuses = isEmployer
    ? ['Active', 'Completed', 'Cancelled']
    : ['Cancelled'];
  if (!roleAllowedStatuses.includes(nextStatus)) {
    throw forbiddenError(
      isEmployer
        ? 'Employers may activate, complete, or cancel a hiring'
        : 'Workers may only cancel an accepted or active hiring',
    );
  }

  const allowedTransitions = VALID_STATUS_TRANSITIONS[hiring.status] ?? [];
  if (!allowedTransitions.includes(nextStatus)) {
    throw validationError([
      {
        field: 'status',
        message: `A hiring cannot move from ${hiring.status} to ${nextStatus}`,
      },
    ]);
  }

  const updated = await Hiring.findOneAndUpdate(
    { _id: hiring._id, status: hiring.status },
    { $set: { status: nextStatus } },
    { new: true, runValidators: true },
  );
  if (!updated) throw conflictError('Hiring status changed; reload and try again');
  return populateHiring(updated);
}
