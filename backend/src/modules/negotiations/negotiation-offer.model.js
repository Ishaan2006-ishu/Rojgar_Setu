import mongoose from 'mongoose';

const negotiationOfferSchema = new mongoose.Schema(
  {
    hiringId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hiring',
      required: true,
      index: true,
    },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PrivateConversation',
    },
    proposedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    proposedByRole: {
      type: String,
      enum: ['employer', 'worker'],
      required: true,
    },
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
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
    workingHours: { type: String, trim: true },
    weeklyOff: { type: String, trim: true },
    jobDuration: { type: String, trim: true },
    startDate: { type: Date, required: true },
    additionalTerms: { type: String, trim: true },
    status: {
      type: String,
      enum: ['Pending', 'Countered', 'Accepted', 'Rejected'],
      default: 'Pending',
      required: true,
    },
    respondedAt: { type: Date },
    respondedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

negotiationOfferSchema.index({ hiringId: 1, createdAt: 1, _id: 1 });

const NegotiationOffer = mongoose.model('NegotiationOffer', negotiationOfferSchema);

export default NegotiationOffer;
