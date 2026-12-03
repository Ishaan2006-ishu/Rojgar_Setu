import mongoose from 'mongoose';
import { assertEmployer } from '../requirements/requirement.service.js';
import { REQUIREMENT_STATUS } from '../requirements/requirement.constants.js';
import Requirement from '../requirements/requirement.model.js';
import WorkerProfile from '../workers/worker.model.js';
import { INVITATION_STATUS } from './invitation.constants.js';
import {
  conflictError,
  forbiddenError,
  fromMongooseValidationError,
  notFoundError,
} from './invitation.errors.js';
import Invitation from './invitation.model.js';

const NEWEST_FIRST = { createdAt: -1, _id: -1 };
const WORKER_SUMMARY_FIELDS =
  'occupation skills experienceYears expectedCompensation availability location.area location.city bio userId';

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

async function getWorkerProfile(user) {
  const profile = await WorkerProfile.findOne({ userId: user._id });
  if (!profile) throw notFoundError('Worker profile not found');
  return profile;
}

function assertPendingAndUnexpired(invitation, now) {
  if (invitation.status !== INVITATION_STATUS.PENDING) {
    throw conflictError(`Invitation is already ${invitation.status}`);
  }
  if (invitation.expiresAt && invitation.expiresAt <= now) {
    throw conflictError('Invitation has expired');
  }
}

export async function sendInvitation(user, requirementId, input) {
  assertEmployer(user);

  const requirement = await Requirement.findById(requirementId);
  if (!requirement) throw notFoundError('Requirement not found');
  if (String(requirement.employer) !== String(user._id)) {
    throw forbiddenError('Only the requirement owner can invite workers');
  }
  if (requirement.status === REQUIREMENT_STATUS.CLOSED) {
    throw conflictError('Requirement is closed and can no longer receive invitations');
  }
  if (
    requirement.status !== REQUIREMENT_STATUS.OPEN ||
    requirement.vacanciesFilled >= requirement.vacanciesTotal
  ) {
    throw conflictError('Requirement has no available vacancies');
  }

  const workerProfile = await WorkerProfile.findById(input.workerProfileId);
  if (!workerProfile) throw notFoundError('Worker profile not found');

  const existingInvitation = await Invitation.findOne({
    requirement: requirement._id,
    workerProfile: workerProfile._id,
    active: true,
  });
  if (existingInvitation) {
    const expiredPending =
      existingInvitation.status === INVITATION_STATUS.PENDING &&
      existingInvitation.expiresAt &&
      existingInvitation.expiresAt <= new Date();
    if (expiredPending) {
      await Invitation.findOneAndUpdate(
        {
          _id: existingInvitation._id,
          status: INVITATION_STATUS.PENDING,
          active: true,
          expiresAt: { $lte: new Date() },
        },
        { $set: { active: false } },
        { new: true },
      );
    } else {
      throw conflictError('An active invitation already exists for this worker and requirement');
    }
  }

  try {
    return await withSchemaValidation(() =>
      Invitation.create({
        requirement: requirement._id,
        employer: user._id,
        workerProfile: workerProfile._id,
        message: input.message,
        status: INVITATION_STATUS.PENDING,
        active: true,
      }),
    );
  } catch (error) {
    if (error.code === 11000) {
      throw conflictError('An active invitation already exists for this worker and requirement');
    }
    throw error;
  }
}

async function paginateInvitations(filter, { page, limit }, populate) {
  const [items, total] = await Promise.all([
    Invitation.find(filter)
      .populate(populate)
      .sort(NEWEST_FIRST)
      .skip((page - 1) * limit)
      .limit(limit),
    Invitation.countDocuments(filter),
  ]);
  return {
    items,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export async function listReceivedInvitations(user, { page, limit, status }) {
  const workerProfile = await getWorkerProfile(user);
  const filter = {
    workerProfile: workerProfile._id,
    ...(status && { status }),
  };
  return paginateInvitations(filter, { page, limit }, 'requirement');
}

export async function listSentInvitations(user, { page, limit, status }) {
  assertEmployer(user);
  const filter = {
    employer: user._id,
    ...(status && { status }),
  };
  const [items, total] = await Promise.all([
    Invitation.find(filter)
      .populate('requirement')
      .populate({
        path: 'workerProfile',
        select: WORKER_SUMMARY_FIELDS,
        populate: { path: 'userId', select: 'name' },
      })
      .sort(NEWEST_FIRST)
      .skip((page - 1) * limit)
      .limit(limit),
    Invitation.countDocuments(filter),
  ]);
  return {
    items,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export async function respondToInvitation(user, invitationId, decision, { now = new Date() } = {}) {
  const workerProfile = await getWorkerProfile(user);
  const invitation = await Invitation.findOne({
    _id: invitationId,
    workerProfile: workerProfile._id,
  });
  if (!invitation) throw notFoundError();
  assertPendingAndUnexpired(invitation, now);

  if (decision === INVITATION_STATUS.REJECTED) {
    const rejected = await Invitation.findOneAndUpdate(
      {
        _id: invitation._id,
        workerProfile: workerProfile._id,
        status: INVITATION_STATUS.PENDING,
        active: true,
        $or: [
          { expiresAt: { $exists: false } },
          { expiresAt: null },
          { expiresAt: { $gt: now } },
        ],
      },
      { $set: { status: INVITATION_STATUS.REJECTED, active: false } },
      { new: true },
    );
    if (!rejected) throw conflictError('Invitation is no longer available for a response');
    return rejected;
  }

  const requirement = await Requirement.findById(invitation.requirement);
  if (
    !requirement ||
    requirement.status !== REQUIREMENT_STATUS.OPEN ||
    requirement.vacanciesFilled >= requirement.vacanciesTotal
  ) {
    throw conflictError('Requirement has no available vacancies');
  }

  const claimedRequirement = await Requirement.findOneAndUpdate(
    {
      _id: requirement._id,
      status: REQUIREMENT_STATUS.OPEN,
      vacanciesFilled: requirement.vacanciesFilled,
      vacanciesTotal: requirement.vacanciesTotal,
    },
    {
      $inc: { vacanciesFilled: 1 },
      ...(requirement.vacanciesFilled + 1 >= requirement.vacanciesTotal && {
        $set: { status: REQUIREMENT_STATUS.FILLED },
      }),
    },
    { new: true },
  );
  if (!claimedRequirement) {
    throw conflictError('Requirement availability changed; try again');
  }

  try {
    const accepted = await Invitation.findOneAndUpdate(
      {
        _id: invitation._id,
        workerProfile: workerProfile._id,
        status: INVITATION_STATUS.PENDING,
        active: true,
        $or: [
          { expiresAt: { $exists: false } },
          { expiresAt: null },
          { expiresAt: { $gt: now } },
        ],
      },
      { $set: { status: INVITATION_STATUS.ACCEPTED } },
      { new: true },
    );
    if (!accepted) {
      await Requirement.updateOne(
        { _id: requirement._id, vacanciesFilled: { $gt: 0 } },
        {
          $inc: { vacanciesFilled: -1 },
          ...(claimedRequirement.status === REQUIREMENT_STATUS.FILLED && {
            $set: { status: REQUIREMENT_STATUS.OPEN },
          }),
        },
      );
      throw conflictError('Invitation is no longer available for a response');
    }
    return accepted;
  } catch (error) {
    if (error.statusCode) throw error;
    await Requirement.updateOne(
      { _id: requirement._id, vacanciesFilled: { $gt: 0 } },
      {
        $inc: { vacanciesFilled: -1 },
        ...(claimedRequirement.status === REQUIREMENT_STATUS.FILLED && {
          $set: { status: REQUIREMENT_STATUS.OPEN },
        }),
      },
    );
    throw error;
  }
}

export async function cancelInvitation(user, invitationId) {
  assertEmployer(user);
  const invitation = await Invitation.findOne({
    _id: invitationId,
    employer: user._id,
  });
  if (!invitation) throw notFoundError();
  if (invitation.status !== INVITATION_STATUS.PENDING) {
    throw conflictError(`Invitation is already ${invitation.status}`);
  }

  const cancelled = await Invitation.findOneAndUpdate(
    {
      _id: invitation._id,
      employer: user._id,
      status: INVITATION_STATUS.PENDING,
      active: true,
    },
    { $set: { status: INVITATION_STATUS.CANCELLED, active: false } },
    { new: true },
  );
  if (!cancelled) throw conflictError('Invitation is no longer available to cancel');
  return cancelled;
}
