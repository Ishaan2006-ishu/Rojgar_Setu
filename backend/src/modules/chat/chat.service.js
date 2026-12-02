import mongoose from 'mongoose';
import Application from '../applications/application.model.js';
import {
  conflictError,
  forbiddenError,
  notFoundError,
  validationError,
} from '../requirements/requirement.errors.js';
import Requirement from '../requirements/requirement.model.js';
import Hiring from '../hirings/hiring.model.js';
import Invitation from '../invitations/invitation.model.js';
import EmployerProfile from '../employers/employer.model.js';
import WorkerProfile from '../workers/worker.model.js';
import Conversation from './conversation.model.js';
import Message, { MESSAGE_MAX_LENGTH } from './message.model.js';

const CONVERSATION_POPULATION = [
  { path: 'employerId', select: 'name' },
  { path: 'employerProfileId', select: 'displayName businessCategory description location.city location.area' },
  { path: 'workerId', select: 'name' },
  { path: 'workerProfileId', select: 'occupation location.city' },
  { path: 'jobId', select: 'title' },
];

const isSameId = (left, right) => String(left) === String(right);

async function findEmployerProfileId(employerId) {
  const profile = await EmployerProfile.findOne({ userId: employerId }).select('_id');
  return profile?._id;
}

function assertObjectId(value, field) {
  if (!mongoose.isValidObjectId(value)) {
    throw validationError([{ field, message: `${field} must be a valid id` }]);
  }
}

function normalizeMessageContent(content) {
  if (typeof content !== 'string') {
    throw validationError([{ field: 'content', message: 'content must be text' }]);
  }
  const normalized = content
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  if (!normalized) {
    throw validationError([{ field: 'content', message: 'Message cannot be empty' }]);
  }
  if (normalized.length > MESSAGE_MAX_LENGTH) {
    throw validationError([
      { field: 'content', message: `Message cannot exceed ${MESSAGE_MAX_LENGTH} characters` },
    ]);
  }
  return normalized;
}

async function resolveContext(contextType, contextId) {
  if (contextType === 'application') {
    const application = await Application.findById(contextId);
    if (!application) throw notFoundError('Application not found');
    const requirement = await Requirement.findById(application.requirement);
    const workerProfile = await WorkerProfile.findById(application.worker);
    if (!requirement || !workerProfile) {
      throw notFoundError('The application participants could not be found');
    }
    return {
      employerId: requirement.employer,
      employerProfileId: await findEmployerProfileId(requirement.employer),
      workerId: workerProfile.userId,
      workerProfileId: workerProfile._id,
      jobId: requirement._id,
      eligibilityMessage: application.status === 'accepted'
        ? null
        : 'The application must be accepted before starting a conversation',
    };
  }

  if (contextType === 'invitation') {
    const invitation = await Invitation.findById(contextId);
    if (!invitation) throw notFoundError('Invitation not found');
    const workerProfile = await WorkerProfile.findById(invitation.workerProfile);
    const requirement = await Requirement.findById(invitation.requirement);
    if (!workerProfile || !requirement) {
      throw notFoundError('The invitation participants or job could not be found');
    }
    return {
      employerId: invitation.employer,
      employerProfileId: await findEmployerProfileId(invitation.employer),
      workerId: workerProfile.userId,
      workerProfileId: workerProfile._id,
      jobId: requirement._id,
      eligibilityMessage: invitation.status === 'accepted' && invitation.active
        ? null
        : 'The invitation must be accepted before starting a conversation',
      relationshipError: !isSameId(invitation.employer, requirement.employer),
    };
  }

  if (contextType === 'hiring') {
    const hiring = await Hiring.findById(contextId);
    if (!hiring) throw notFoundError('Hiring offer not found');
    const workerProfile = await WorkerProfile.findById(hiring.workerId);
    if (!workerProfile || !hiring.jobId) {
      throw notFoundError('The hiring participants or job could not be found');
    }
    return {
      employerId: hiring.employerId,
      employerProfileId: await findEmployerProfileId(hiring.employerId),
      workerId: workerProfile.userId,
      workerProfileId: workerProfile._id,
      jobId: hiring.jobId,
      eligibilityMessage: ['Pending', 'Accepted', 'Active'].includes(hiring.status)
        ? null
        : 'A conversation is unavailable for this hiring status',
    };
  }

  throw validationError([
    { field: 'contextType', message: 'contextType must be application, invitation, or hiring' },
  ]);
}

function assertParticipant(conversation, userId) {
  if (
    !isSameId(conversation.employerId, userId)
    && !isSameId(conversation.workerId, userId)
  ) {
    throw forbiddenError('You are not authorized to access this conversation');
  }
}

export async function createConversation(userId, { contextType, contextId }) {
  if (!['application', 'invitation', 'hiring'].includes(contextType)) {
    throw validationError([
      { field: 'contextType', message: 'contextType must be application, invitation, or hiring' },
    ]);
  }
  assertObjectId(contextId, 'contextId');

  const resolvedContext = await resolveContext(contextType, contextId);
  const {
    eligibilityMessage,
    relationshipError,
    ...participants
  } = resolvedContext;
  if (
    !isSameId(participants.employerId, userId)
    && !isSameId(participants.workerId, userId)
  ) {
    throw forbiddenError('Only the employer or worker in this hiring context can start a conversation');
  }
  if (relationshipError) {
    throw forbiddenError('The invitation employer does not own the linked job');
  }
  if (eligibilityMessage) throw conflictError(eligibilityMessage);

  const participantsAndJob = {
    employerId: participants.employerId,
    workerId: participants.workerId,
    jobId: participants.jobId,
  };
  let conversation = await Conversation.findOne(participantsAndJob);
  if (!conversation) {
    try {
      conversation = await Conversation.create({
        ...participants,
        contextType,
        contextId,
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      conversation = await Conversation.findOne(participantsAndJob);
      if (!conversation) throw error;
    }
  }

  return conversation.populate(CONVERSATION_POPULATION);
}

export async function listConversations(userId) {
  const conversations = await Conversation.find({
    $or: [{ employerId: userId }, { workerId: userId }],
  })
    .sort({ updatedAt: -1, _id: -1 })
    .populate(CONVERSATION_POPULATION)
    .lean();
  return conversations;
}

export async function listMessages(userId, conversationId) {
  assertObjectId(conversationId, 'conversationId');
  const conversation = await Conversation.findById(conversationId).select('employerId workerId');
  if (!conversation) throw notFoundError('Conversation not found');
  assertParticipant(conversation, userId);

  const messages = await Message.find({ conversationId })
    .sort({ createdAt: -1, _id: -1 })
    .limit(100)
    .populate('senderId', 'name')
    .lean();
  return messages.reverse();
}

export async function saveMessage(userId, conversationId, content) {
  assertObjectId(conversationId, 'conversationId');
  const normalizedContent = normalizeMessageContent(content);
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) throw notFoundError('Conversation not found');
  assertParticipant(conversation, userId);

  const message = await Message.create({
    conversationId,
    senderId: userId,
    content: normalizedContent,
  });
  const saved = await message.populate('senderId', 'name');
  await Conversation.updateOne(
    { _id: conversation._id },
    { $set: { lastMessage: normalizedContent, lastMessageAt: saved.createdAt } },
  );
  return saved.toObject();
}

export async function getConversationForParticipant(userId, conversationId) {
  assertObjectId(conversationId, 'conversationId');
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) throw notFoundError('Conversation not found');
  assertParticipant(conversation, userId);
  return conversation;
}
