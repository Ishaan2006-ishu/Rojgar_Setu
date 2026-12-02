import { Server } from 'socket.io';
import { verifyAccessToken } from '../auth/auth.service.js';
import * as chatService from './chat.service.js';

function getSocketToken(socket) {
  const token = socket.handshake.auth?.token;
  if (typeof token === 'string' && token.trim()) return token.trim();

  const authorization = socket.handshake.headers.authorization;
  const match = authorization?.match(/^Bearer ([^\s]+)$/i);
  return match?.[1];
}

function socketError(error) {
  return {
    success: false,
    error: {
      code: error.statusCode ? error.code ?? 'CHAT_ERROR' : 'CHAT_ERROR',
      message: error.statusCode
        ? error.message
        : 'The chat request could not be completed',
    },
  };
}

export function attachChatSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: true },
  });

  io.use(async (socket, next) => {
    try {
      const token = getSocketToken(socket);
      if (!token) {
        const error = new Error('Bearer access token is required');
        error.data = { code: 'UNAUTHORIZED' };
        next(error);
        return;
      }

      const { user } = await verifyAccessToken(token);
      socket.data.userId = String(user._id);
      next();
    } catch (error) {
      const authenticationError = new Error(
        error.statusCode ? error.message : 'Socket authentication failed',
      );
      authenticationError.data = { code: 'UNAUTHORIZED' };
      next(authenticationError);
    }
  });

  io.on('connection', (socket) => {
    socket.data.joinedConversations = new Set();

    socket.on('conversation:join', async (payload = {}, acknowledge) => {
      try {
        const conversation = await chatService.getConversationForParticipant(
          socket.data.userId,
          payload.conversationId,
        );
        const room = `conversation:${conversation._id}`;
        await socket.join(room);
        socket.data.joinedConversations.add(String(conversation._id));
        acknowledge?.({ success: true, data: { conversationId: String(conversation._id) } });
      } catch (error) {
        const response = socketError(error);
        if (typeof acknowledge === 'function') acknowledge(response);
        else socket.emit('chat:error', response.error);
      }
    });

    socket.on('message:send', async (payload = {}, acknowledge) => {
      try {
        const conversationId = String(payload.conversationId ?? '');
        if (!socket.data.joinedConversations.has(conversationId)) {
          const error = new Error('Join this conversation before sending a message');
          error.code = 'FORBIDDEN';
          error.statusCode = 403;
          throw error;
        }

        const message = await chatService.saveMessage(
          socket.data.userId,
          conversationId,
          payload.content,
        );
        const response = { success: true, data: message };
        io.to(`conversation:${conversationId}`).emit('message:new', message);
        acknowledge?.(response);
      } catch (error) {
        const response = socketError(error);
        if (typeof acknowledge === 'function') acknowledge(response);
        else socket.emit('chat:error', response.error);
      }
    });
  });

  return io;
}
