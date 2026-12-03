import mongoose from 'mongoose';

const conversationSchema = new mongoose.Schema(
  {
    employerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    employerProfileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'EmployerProfile',
    },
    workerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    workerProfileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WorkerProfile',
      required: true,
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Requirement',
      required: true,
    },
    contextType: {
      type: String,
      enum: ['application', 'invitation', 'hiring'],
      required: true,
    },
    contextId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    lastMessage: { type: String, default: '' },
    lastMessageAt: { type: Date },
  },
  { timestamps: true },
);

conversationSchema.index(
  { employerId: 1, workerId: 1, jobId: 1 },
  { unique: true, name: 'unique_chat_per_employer_worker_job' },
);
conversationSchema.index({ employerId: 1, updatedAt: -1 });
conversationSchema.index({ workerId: 1, updatedAt: -1 });

const Conversation = mongoose.model('Conversation', conversationSchema);

export default Conversation;
