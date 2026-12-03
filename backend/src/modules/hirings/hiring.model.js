import mongoose from 'mongoose';

const HIRING_STATUSES = [
  'Pending',
  'Accepted',
  'Rejected',
  'Active',
  'Completed',
  'Cancelled',
];
const ACTIVE_HIRING_STATUSES = ['Pending', 'Active'];
const SERVICE_STATUSES = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'AWAITING_EMPLOYER_CONFIRMATION',
  'EMPLOYER_CONFIRMED',
  'DISPUTED',
];

const hiringSchema = new mongoose.Schema(
  {
    employerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    workerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WorkerProfile',
      required: true,
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Requirement',
    },
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
    },
    invitationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invitation',
    },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PrivateConversation',
    },
    title: { type: String, required: true, trim: true },
    compensationAmount: {
      type: Number,
      required: true,
      min: [Number.MIN_VALUE, 'compensationAmount must be greater than 0'],
    },
    compensationType: {
      type: String,
      enum: ['Hourly', 'Daily', 'Monthly', 'Fixed'],
      required: true,
    },
    workDuration: { type: String, trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date },
    terms: { type: String, trim: true },
    workingHours: { type: String, trim: true },
    weeklyOff: { type: String, trim: true },
    status: {
      type: String,
      enum: HIRING_STATUSES,
      default: 'Pending',
    },
    serviceStatus: {
      type: String,
      enum: SERVICE_STATUSES,
      default: 'NOT_STARTED',
    },
    completedAt: { type: Date },
    employerConfirmedAt: { type: Date },
    disputedAt: { type: Date },
    disputeDescription: { type: String, trim: true, maxlength: 2000 },
    negotiationStatus: {
      type: String,
      enum: ['Pending', 'Countered', 'Accepted', 'Rejected'],
      default: 'Pending',
    },
    currentOfferId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'NegotiationOffer',
    },
    negotiationOfferIds: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'NegotiationOffer',
    }],
    agreementFinalized: { type: Boolean, default: false },
    finalAgreedAmount: { type: Number, min: Number.MIN_VALUE },
    finalCompensationType: {
      type: String,
      enum: ['Hourly', 'Daily', 'Monthly', 'Fixed'],
    },
    finalWorkingHours: { type: String, trim: true },
    finalWeeklyOff: { type: String, trim: true },
    finalJobDuration: { type: String, trim: true },
    finalStartDate: { type: Date },
    finalAdditionalTerms: { type: String, trim: true },
  },
  { timestamps: true },
);

hiringSchema.index({ employerId: 1, status: 1, createdAt: -1 });
hiringSchema.index({ workerId: 1, status: 1, createdAt: -1 });
hiringSchema.index({ status: 1 });
hiringSchema.index(
  { applicationId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      applicationId: { $type: 'objectId' },
      status: { $in: ACTIVE_HIRING_STATUSES },
    },
    name: 'unique_active_hiring_per_application',
  },
);
hiringSchema.index(
  { invitationId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      invitationId: { $type: 'objectId' },
      status: { $in: ACTIVE_HIRING_STATUSES },
    },
    name: 'unique_active_hiring_per_invitation',
  },
);
hiringSchema.index(
  { employerId: 1, workerId: 1, jobId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      jobId: { $type: 'objectId' },
      status: { $in: ACTIVE_HIRING_STATUSES },
    },
    name: 'unique_active_hiring_per_employer_worker_job',
  },
);

const Hiring = mongoose.model('Hiring', hiringSchema);

export { SERVICE_STATUSES };
export default Hiring;
