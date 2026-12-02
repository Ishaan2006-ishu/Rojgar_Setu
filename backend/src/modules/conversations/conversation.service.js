import mongoose from 'mongoose';
import Application from '../applications/application.model.js';
import Hiring from '../hirings/hiring.model.js';
import {
  conflictError,
  forbiddenError,
  fromMongooseValidationError,
  notFoundError,
  validationError,
} from '../requirements/requirement.errors.js';
import Requirement from '../requirements/requirement.model.js';
import WorkerProfile from '../workers/worker.model.js';
import NegotiationOffer from '../negotiations/negotiation-offer.model.js';
import Conversation from './conversation.model.js';
import Message from './message.model.js';

const MESSAGE_MAX_LENGTH = 2000;
const CONVERSATION_POPULATION = [
  { path: 'employerUserId', select: 'name' },
  { path: 'workerUserId', select: 'name' },
  { path: 'workerProfileId', select: 'occupation' },
  { path: 'requirementId', select: 'title' },
  { path: 'hiringId', select: 'title status' },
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

async function resolveApplication(applicationId) {
  const application = await Application.findById(applicationId);
  if (!application) throw notFoundError('Application not found');
  const [requirement, workerProfile] = await Promise.all([
    Requirement.findById(application.requirement).select('_id employer'),
    WorkerProfile.findById(application.worker).select('_id userId'),
  ]);
  if (!requirement) throw notFoundError('Requirement not found');
  if (!workerProfile) throw notFoundError('Worker profile not found');
  return { application, requirement, workerProfile };
}

async function createOrRetrieveConversation(filter, document) {
  const existing = await Conversation.findOne(filter);
  if (existing) return existing;

  try {
    return await Conversation.create(document);
  } catch (error) {
    if (error.code !== 11000) throw error;
    const duplicate = await Conversation.findOne(filter);
    if (duplicate) return duplicate;
    throw error;
  }
}

async function conversationForApplication(applicationId, document) {
  return createOrRetrieveConversation({ applicationId }, {
    ...document,
    applicationId,
  });
}

async function assertApplicationParticipant(applicationId, userId) {
  const context = await resolveApplication(applicationId);
  const isEmployer = isSameId(context.requirement.employer, userId);
  const isWorker = isSameId(context.workerProfile.userId, userId);
  if (!isEmployer && !isWorker) {
    throw forbiddenError('Only the application participants may open this conversation');
  }
  if (context.application.status !== 'accepted') {
    throw conflictError('A conversation is available only after the application is accepted');
  }
  return context;
}

export async function ensureConversationForAcceptedApplication(application) {
  const context = await resolveApplication(application._id);
  if (context.application.status !== 'accepted') {
    throw conflictError('A conversation is available only after the application is accepted');
  }
  return conversationForApplication(application._id, {
    employerUserId: context.requirement.employer,
    workerUserId: context.workerProfile.userId,
    workerProfileId: context.workerProfile._id,
    requirementId: context.requirement._id,
  });
}

export async function getOrCreateApplicationConversation(applicationId, userId) {
  const context = await assertApplicationParticipant(applicationId, userId);
  return conversationForApplication(applicationId, {
    employerUserId: context.requirement.employer,
    workerUserId: context.workerProfile.userId,
    workerProfileId: context.workerProfile._id,
    requirementId: context.requirement._id,
  });
}

async function findHiringConversation(hiring) {
  if (hiring.applicationId) {
    const applicationConversation = await Conversation.findOne({
      applicationId: hiring.applicationId,
    });
    if (applicationConversation) return applicationConversation;
  }
  return Conversation.findOne({ hiringId: hiring._id });
}

async function attachConversationToHiring(hiring, conversation) {
  if (!isSameId(conversation.employerUserId, hiring.employerId)) {
    throw conflictError('The existing conversation participants do not match this hiring');
  }
  const workerProfile = await WorkerProfile.findById(hiring.workerId).select('userId');
  if (!workerProfile || !isSameId(conversation.workerUserId, workerProfile.userId)) {
    throw conflictError('The existing conversation participants do not match this hiring');
  }
  if (!isSameId(conversation.hiringId, hiring._id)) {
    conversation.hiringId = hiring._id;
    await conversation.save();
  }
  await Hiring.updateOne(
    { _id: hiring._id },
    { $set: { conversationId: conversation._id } },
  );
  await NegotiationOffer.updateMany(
    { hiringId: hiring._id, conversationId: { $exists: false } },
    { $set: { conversationId: conversation._id } },
  );
  hiring.conversationId = conversation._id;
  return conversation;
}

export async function associateApplicationConversationWithHiring(hiring) {
  if (!hiring.applicationId) return null;
  let conversation = await Conversation.findOne({ applicationId: hiring.applicationId });
  if (!conversation) {
    const application = await Application.findById(hiring.applicationId);
    if (application?.status === 'accepted') {
      conversation = await ensureConversationForAcceptedApplication(application);
    }
  }
  return conversation ? attachConversationToHiring(hiring, conversation) : null;
}

export async function ensureConversationForAcceptedHiring(hiring) {
  if (!['Accepted', 'Active', 'Completed'].includes(hiring.status)) {
    throw conflictError('A conversation is available after the hiring offer is accepted');
  }

  const workerProfile = await WorkerProfile.findById(hiring.workerId).select('_id userId');
  if (!workerProfile) throw notFoundError('Worker profile not found');

  const existing = await findHiringConversation(hiring);
  if (existing) {
    return attachConversationToHiring(hiring, existing);
  }

  const filter = hiring.applicationId
    ? { applicationId: hiring.applicationId }
    : { hiringId: hiring._id };
  const conversation = await createOrRetrieveConversation(filter, {
    employerUserId: hiring.employerId,
    workerUserId: workerProfile.userId,
    workerProfileId: workerProfile._id,
    requirementId: hiring.jobId,
    ...(hiring.applicationId && { applicationId: hiring.applicationId }),
    hiringId: hiring._id,
  });
  return attachConversationToHiring(hiring, conversation);
}

export async function getOrCreateHiringConversation(hiringId, userId) {
  const hiring = await Hiring.findById(hiringId);
  if (!hiring) throw notFoundError('Hiring not found');
  const workerProfile = await WorkerProfile.findById(hiring.workerId).select('_id userId');
  if (!workerProfile) throw notFoundError('Worker profile not found');
  if (
    !isSameId(hiring.employerId, userId)
    && !isSameId(workerProfile.userId, userId)
  ) {
    throw forbiddenError('Only the hiring participants may open this conversation');
  }

  const existing = await findHiringConversation(hiring);
  if (existing) {
    if (
      !isSameId(existing.employerUserId, hiring.employerId)
      || !isSameId(existing.workerUserId, workerProfile.userId)
    ) {
      throw conflictError('The existing conversation participants do not match this hiring');
    }
    if (
      ['Accepted', 'Active', 'Completed'].includes(hiring.status)
      && !isSameId(existing.hiringId, hiring._id)
    ) {
      await attachConversationToHiring(hiring, existing);
    }
    return existing;
  }
  return ensureConversationForAcceptedHiring(hiring);
}

export async function listConversations(userId) {
  return Conversation.find({
    $or: [{ employerUserId: userId }, { workerUserId: userId }],
  })
    .sort({ lastMessageAt: -1, updatedAt: -1, _id: -1 })
    .populate(CONVERSATION_POPULATION)
    .lean();
}

async function loadParticipantConversation(conversationId, userId) {
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) throw notFoundError('Conversation not found');
  if (
    !isSameId(conversation.employerUserId, userId)
    && !isSameId(conversation.workerUserId, userId)
  ) {
    throw forbiddenError('You are not a participant in this conversation');
  }
  return conversation;
}

export async function getConversation(conversationId, userId) {
  const conversation = await loadParticipantConversation(conversationId, userId);
  return conversation.populate(CONVERSATION_POPULATION);
}

export async function listMessages(conversationId, userId, { before, limit }) {
  await loadParticipantConversation(conversationId, userId);
  const filter = { conversationId };
  if (before) {
    const cursor = await Message.findOne({ _id: before, conversationId }).select('createdAt');
    if (!cursor) {
      throw validationError([{
        field: 'before',
        message: 'before must identify a message in this conversation',
      }]);
    }
    filter.$or = [
      { createdAt: { $lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, _id: { $lt: cursor._id } },
    ];
  }

  const messages = await Message.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .populate({ path: 'senderId', select: 'name' })
    .lean();
  const hasMore = messages.length > limit;
  const items = messages.slice(0, limit).reverse();
  return {
    items,
    hasMore,
    nextBefore: hasMore ? items[0]?._id : null,
  };
}

export async function sendMessage(conversationId, senderId, content) {
  const conversation = await loadParticipantConversation(conversationId, senderId);
  if (!content || content.length > MESSAGE_MAX_LENGTH) {
    throw validationError([{
      field: 'content',
      message: `content must contain 1 to ${MESSAGE_MAX_LENGTH} characters`,
    }]);
  }

  const message = await withSchemaValidation(() => Message.create({
    conversationId: conversation._id,
    senderId,
    content,
  }));
  await Conversation.findOneAndUpdate(
    {
      _id: conversation._id,
      $or: [
        { lastMessageAt: { $exists: false } },
        { lastMessageAt: { $lte: message.createdAt } },
      ],
    },
    {
      $set: {
        lastMessagePreview: message.content.slice(0, 160),
        lastMessageAt: message.createdAt,
      },
    },
    { new: true },
  );
  return message.populate({ path: 'senderId', select: 'name' });
}
