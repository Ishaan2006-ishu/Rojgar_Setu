import { Router } from 'express';
import { requireAuthentication } from '../auth/auth.middleware.js';
import {
  cancelInvitation,
  listReceivedInvitations,
  respondToInvitation,
} from './invitation.controller.js';
import {
  validateInvitationId,
  validateInvitationPagination,
  validateInvitationResponse,
} from './invitation.validator.js';

const router = Router();

router.use(requireAuthentication);
router.get('/me', validateInvitationPagination, listReceivedInvitations);
router.patch('/:id/response', validateInvitationId, validateInvitationResponse, respondToInvitation);
router.patch('/:id/cancel', validateInvitationId, cancelInvitation);

export default router;
