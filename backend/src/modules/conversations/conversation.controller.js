import * as conversationService from './conversation.service.js';

function forwardErrors(handler) {
  return async function handleRequest(req, res, next) {
    try {
      await handler(req, res);
    } catch (error) {
      next(error);
    }
  };
}

export const listConversationsHandler = forwardErrors(async (req, res) => {
  const conversations = await conversationService.listConversations(req.user.id);
  res.status(200).json({ success: true, data: conversations });
});

export const openApplicationConversationHandler = forwardErrors(async (req, res) => {
  const conversation = await conversationService.getOrCreateApplicationConversation(
    req.params.applicationId,
    req.user.id,
  );
  res.status(200).json({ success: true, data: conversation });
});

export const openHiringConversationHandler = forwardErrors(async (req, res) => {
  const conversation = await conversationService.getOrCreateHiringConversation(
    req.params.hiringId,
    req.user.id,
  );
  res.status(200).json({ success: true, data: conversation });
});

export const getConversationHandler = forwardErrors(async (req, res) => {
  const conversation = await conversationService.getConversation(
    req.params.conversationId,
    req.user.id,
  );
  res.status(200).json({ success: true, data: conversation });
});

export const listMessagesHandler = forwardErrors(async (req, res) => {
  const result = await conversationService.listMessages(
    req.params.conversationId,
    req.user.id,
    req.validatedQuery,
  );
  res.status(200).json({ success: true, data: result });
});

export const sendMessageHandler = forwardErrors(async (req, res) => {
  const message = await conversationService.sendMessage(
    req.params.conversationId,
    req.user.id,
    req.validatedBody.content,
  );
  res.status(201).json({ success: true, data: message });
});
