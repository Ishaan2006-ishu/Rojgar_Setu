import { Router } from 'express';
import { requireAuthentication } from '../auth/auth.middleware.js';
import {
  createConversation,
  listConversations,
  listMessages,
} from './chat.controller.js';

const router = Router();

router.use(requireAuthentication);
router.post('/conversations', createConversation);
router.get('/conversations', listConversations);
router.get('/conversations/:conversationId/messages', listMessages);

export default router;
