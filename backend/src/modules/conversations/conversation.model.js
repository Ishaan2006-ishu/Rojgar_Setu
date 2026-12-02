import mongoose from 'mongoose';

const conversationSchema = new mongoose.Schema(
  {
    employerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    workerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    workerProfileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WorkerProfile',
      required: true,
    },
    requirementId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Requirement',
      required: true,
    },
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
    },
    hiringId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hiring',
    },
    lastMessagePreview: { type: String, trim: true, maxlength: 160, default: '' },
    lastMessageAt: { type: Date },
  },
  { timestamps: true },
);

conversationSchema.index(
  { applicationId: 1 },
  {
    unique: true,
    partialFilterExpression: { applicationId: { $type: 'objectId' } },
    name: 'unique_conversation_per_application',
  },
);
conversationSchema.index(
  { hiringId: 1 },
  {
    unique: true,
    partialFilterExpression: { hiringId: { $type: 'objectId' } },
    name: 'unique_conversation_per_hiring',
  },
);
conversationSchema.index({ employerUserId: 1, lastMessageAt: -1, updatedAt: -1 });
conversationSchema.index({ workerUserId: 1, lastMessageAt: -1, updatedAt: -1 });

const Conversation = mongoose.model('PrivateConversation', conversationSchema);

export default Conversation;
