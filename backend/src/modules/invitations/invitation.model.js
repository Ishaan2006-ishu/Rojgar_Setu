import mongoose from 'mongoose';
import { INVITATION_STATUSES } from './invitation.constants.js';

const invitationSchema = new mongoose.Schema(
  {
    requirement: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Requirement',
      required: true,
    },
    employer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    workerProfile: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WorkerProfile',
      required: true,
    },
    message: { type: String, trim: true, maxlength: 500 },
    status: {
      type: String,
      enum: INVITATION_STATUSES,
      default: 'pending',
      required: true,
    },
    active: { type: Boolean, default: true, required: true },
    expiresAt: { type: Date },
  },
  { timestamps: true },
);

invitationSchema.index(
  { requirement: 1, workerProfile: 1 },
  {
    unique: true,
    partialFilterExpression: { active: true },
    name: 'unique_active_invitation_per_requirement_worker',
  },
);
invitationSchema.index({ workerProfile: 1, createdAt: -1, _id: -1 });
invitationSchema.index({ employer: 1, createdAt: -1, _id: -1 });

const Invitation = mongoose.model('Invitation', invitationSchema);

export default Invitation;
