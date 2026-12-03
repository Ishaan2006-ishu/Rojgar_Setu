import mongoose from 'mongoose';

const MESSAGE_MAX_LENGTH = 4000;

const messageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: MESSAGE_MAX_LENGTH,
    },
  },
  { timestamps: true },
);

messageSchema.index({ conversationId: 1, createdAt: -1, _id: -1 });

const Message = mongoose.model('Message', messageSchema);

export { MESSAGE_MAX_LENGTH };
export default Message;
