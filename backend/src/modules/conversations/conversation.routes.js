import { Router } from 'express';
import { requireAuthentication } from '../auth/auth.middleware.js';
import {
  getConversationHandler,
  listConversationsHandler,
  listMessagesHandler,
  openApplicationConversationHandler,
  openHiringConversationHandler,
  sendMessageHandler,
} from './conversation.controller.js';
import {
  validateApplicationId,
  validateConversationId,
  validateCreateMessage,
  validateHiringId,
  validateMessagesQuery,
} from './conversation.validation.js';

const router = Router();

router.use(requireAuthentication);
router.get('/', listConversationsHandler);
router.post(
  '/applications/:applicationId/open',
  validateApplicationId,
  openApplicationConversationHandler,
);
router.post(
  '/hirings/:hiringId/open',
  validateHiringId,
  openHiringConversationHandler,
);
router.get('/:conversationId/messages', validateConversationId, validateMessagesQuery, listMessagesHandler);
router.post('/:conversationId/messages', validateConversationId, validateCreateMessage, sendMessageHandler);
router.get('/:conversationId', validateConversationId, getConversationHandler);

export default router;
