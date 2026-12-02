import * as chatService from './chat.service.js';

export async function createConversation(req, res) {
  const conversation = await chatService.createConversation(
    req.user._id,
    req.body ?? {},
  );
  res.status(201).json({ success: true, data: conversation });
}

export async function listConversations(req, res) {
  const conversations = await chatService.listConversations(req.user._id);
  res.json({ success: true, data: conversations });
}

export async function listMessages(req, res) {
  const messages = await chatService.listMessages(req.user._id, req.params.conversationId);
  res.json({ success: true, data: messages });
}
