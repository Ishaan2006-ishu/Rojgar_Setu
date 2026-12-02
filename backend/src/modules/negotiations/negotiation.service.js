import mongoose from 'mongoose';
import {
  conflictError,
  forbiddenError,
  fromMongooseValidationError,
  notFoundError,
  validationError,
} from '../requirements/requirement.errors.js';
import Hiring from '../hirings/hiring.model.js';
import WorkerProfile from '../workers/worker.model.js';
import NegotiationOffer from './negotiation-offer.model.js';
import { ensureConversationForAcceptedHiring } from '../conversations/conversation.service.js';

const isSameId = (left, right) => String(left) === String(right);
const OFFER_POPULATION = [
  { path: 'proposedBy', select: 'name' },
  { path: 'recipientId', select: 'name' },
];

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

async function getParticipantHiring(hiringId, userId) {
  const hiring = await Hiring.findById(hiringId);
  if (!hiring) throw notFoundError('Hiring not found');

  const isEmployer = isSameId(hiring.employerId, userId);
  let isWorker = false;
  if (!isEmployer) {
    const worker = await WorkerProfile.findById(hiring.workerId).select('userId');
    isWorker = isSameId(worker?.userId, userId);
  }
  if (!isEmployer && !isWorker) {
    throw forbiddenError('Only the employer and worker associated with this hiring may negotiate');
  }

  return { hiring, role: isEmployer ? 'employer' : 'worker' };
}

export async function initializeNegotiationOffer(hiring) {
  if (hiring.currentOfferId) {
    return NegotiationOffer.findById(hiring.currentOfferId);
  }
  if (hiring.status !== 'Pending' || hiring.agreementFinalized) return null;

  const worker = await WorkerProfile.findById(hiring.workerId).select('userId');
  if (!worker) throw notFoundError('Worker profile not found');
  const offer = await withSchemaValidation(() => NegotiationOffer.create({
    hiringId: hiring._id,
    conversationId: hiring.conversationId,
    proposedBy: hiring.employerId,
    proposedByRole: 'employer',
    recipientId: worker.userId,
    compensationAmount: hiring.compensationAmount,
    compensationType: hiring.compensationType,
    workingHours: hiring.workingHours,
    weeklyOff: hiring.weeklyOff,
    jobDuration: hiring.workDuration,
    startDate: hiring.startDate,
    additionalTerms: hiring.terms,
    status: 'Pending',
  }));
  const linked = await Hiring.findOneAndUpdate(
    {
      _id: hiring._id,
      status: 'Pending',
      $or: [{ currentOfferId: { $exists: false } }, { currentOfferId: null }],
    },
    {
      $set: { currentOfferId: offer._id, negotiationStatus: 'Pending' },
      $push: { negotiationOfferIds: offer._id },
    },
    { new: true },
  );
  if (linked) return offer;

  await NegotiationOffer.deleteOne({ _id: offer._id });
  const latestHiring = await Hiring.findById(hiring._id);
  return latestHiring?.currentOfferId
    ? NegotiationOffer.findById(latestHiring.currentOfferId)
    : null;
}

export async function getNegotiationHistory(hiringId, userId) {
  const { hiring } = await getParticipantHiring(hiringId, userId);
  await initializeNegotiationOffer(hiring);
  const [offers, latestHiring] = await Promise.all([
    NegotiationOffer.find({ hiringId: hiring._id })
      .sort({ createdAt: 1, _id: 1 })
      .populate(OFFER_POPULATION)
      .lean(),
    Hiring.findById(hiring._id).select(
      'negotiationStatus currentOfferId agreementFinalized finalAgreedAmount finalCompensationType finalWorkingHours finalWeeklyOff finalJobDuration finalStartDate finalAdditionalTerms',
    ).lean(),
  ]);
  return { offers, ...latestHiring };
}

function assertNegotiationOpen(hiring) {
  if (hiring.status !== 'Pending' || hiring.agreementFinalized) {
    throw conflictError('Negotiation is no longer open for this hiring');
  }
}

export async function submitCounteroffer(hiringId, userId, payload) {
  const { hiring, role } = await getParticipantHiring(hiringId, userId);
  assertNegotiationOpen(hiring);
  const currentOffer = await initializeNegotiationOffer(hiring);
  if (!currentOffer) throw conflictError('There is no pending offer to respond to');
  if (currentOffer.status !== 'Pending') {
    throw conflictError('The latest offer has already been processed');
  }
  if (currentOffer.proposedByRole === role) {
    throw conflictError('Wait for the other party to respond to the latest offer');
  }

  let recipientId = hiring.employerId;
  if (role === 'employer') {
    const worker = await WorkerProfile.findById(hiring.workerId).select('userId');
    if (!worker) throw notFoundError('Worker profile not found');
    recipientId = worker.userId;
  }
  const nextOffer = await withSchemaValidation(() => NegotiationOffer.create({
    hiringId: hiring._id,
    conversationId: hiring.conversationId,
    proposedBy: userId,
    proposedByRole: role,
    recipientId,
    ...payload,
    status: 'Pending',
  }));
  const markedCountered = await NegotiationOffer.findOneAndUpdate(
    { _id: currentOffer._id, hiringId: hiring._id, status: 'Pending' },
    { $set: { status: 'Countered', respondedAt: new Date(), respondedBy: userId } },
    { new: true },
  );
  if (!markedCountered) {
    await NegotiationOffer.deleteOne({ _id: nextOffer._id });
    throw conflictError('The latest offer has already been processed');
  }

  const linked = await Hiring.findOneAndUpdate(
    {
      _id: hiring._id,
      status: 'Pending',
      currentOfferId: currentOffer._id,
      agreementFinalized: { $ne: true },
    },
    {
      $set: { currentOfferId: nextOffer._id, negotiationStatus: 'Countered' },
      $push: { negotiationOfferIds: nextOffer._id },
    },
    { new: true },
  );
  if (!linked) {
    await NegotiationOffer.updateOne(
      { _id: currentOffer._id, status: 'Countered', respondedBy: userId },
      { $set: { status: 'Pending' }, $unset: { respondedAt: 1, respondedBy: 1 } },
    );
    await NegotiationOffer.deleteOne({ _id: nextOffer._id });
    throw conflictError('Hiring changed while submitting the counteroffer; reload and try again');
  }
  return nextOffer.populate(OFFER_POPULATION);
}

export async function respondToOffer(offerId, userId, decision) {
  const normalizedDecision = {
    Accept: 'Accepted',
    Reject: 'Rejected',
    accept: 'Accepted',
    reject: 'Rejected',
    Accepted: 'Accepted',
    Rejected: 'Rejected',
  }[decision];
  if (!normalizedDecision) {
    throw validationError([{ field: 'decision', message: 'decision must be Accept or Reject' }]);
  }

  const offer = await NegotiationOffer.findById(offerId);
  if (!offer) throw notFoundError('Negotiation offer not found');
  if (!isSameId(offer.recipientId, userId)) {
    throw forbiddenError('Only the intended recipient may respond to this offer');
  }
  const hiring = await Hiring.findById(offer.hiringId);
  if (!hiring) throw notFoundError('Hiring not found');
  assertNegotiationOpen(hiring);

  const processed = await NegotiationOffer.findOneAndUpdate(
    {
      _id: offer._id,
      hiringId: hiring._id,
      status: 'Pending',
    },
    {
      $set: {
        status: normalizedDecision,
        respondedAt: new Date(),
        respondedBy: userId,
      },
    },
    { new: true },
  );
  if (!processed) throw conflictError('Only the latest pending offer can be answered');
  if (!isSameId(hiring.currentOfferId, offer._id)) {
    await NegotiationOffer.updateOne(
      { _id: offer._id, status: normalizedDecision, respondedBy: userId },
      { $set: { status: 'Pending' }, $unset: { respondedAt: 1, respondedBy: 1 } },
    );
    throw conflictError('Only the latest pending offer can be answered');
  }

  const updates = normalizedDecision === 'Accepted'
    ? {
      status: 'Accepted',
      negotiationStatus: 'Accepted',
      agreementFinalized: true,
      finalAgreedAmount: offer.compensationAmount,
      finalCompensationType: offer.compensationType,
      finalWorkingHours: offer.workingHours ?? '',
      finalWeeklyOff: offer.weeklyOff ?? '',
      finalJobDuration: offer.jobDuration ?? '',
      finalStartDate: offer.startDate,
      finalAdditionalTerms: offer.additionalTerms ?? '',
      compensationAmount: offer.compensationAmount,
      compensationType: offer.compensationType,
      workingHours: offer.workingHours ?? '',
      weeklyOff: offer.weeklyOff ?? '',
      workDuration: offer.jobDuration ?? '',
      startDate: offer.startDate,
      terms: offer.additionalTerms ?? '',
    }
    : { status: 'Rejected', negotiationStatus: 'Rejected' };
  const updatedHiring = await Hiring.findOneAndUpdate(
    {
      _id: hiring._id,
      status: 'Pending',
      currentOfferId: offer._id,
      agreementFinalized: { $ne: true },
    },
    { $set: updates },
    { new: true, runValidators: true },
  );
  if (!updatedHiring) {
    await NegotiationOffer.updateOne(
      { _id: offer._id, status: normalizedDecision, respondedBy: userId },
      { $set: { status: 'Pending' }, $unset: { respondedAt: 1, respondedBy: 1 } },
    );
    throw conflictError('Hiring changed while responding; reload and try again');
  }
  if (normalizedDecision === 'Accepted') {
    await ensureConversationForAcceptedHiring(updatedHiring);
  }
  return processed.populate(OFFER_POPULATION);
}
