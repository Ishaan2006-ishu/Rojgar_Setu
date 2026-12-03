import { Router } from 'express';
import { requireAuthentication } from '../auth/auth.middleware.js';
import { assertEmployer } from '../requirements/requirement.service.js';
import {
  cancelInvitation,
  listReceivedInvitations,
  listSentInvitations,
  respondToInvitation,
} from './invitation.controller.js';
import {
  validateInvitationId,
  validateInvitationPagination,
  validateInvitationResponse,
} from './invitation.validator.js';

const router = Router();

function requireEmployer(req, res, next) {
  assertEmployer(req.user);
  next();
}

router.use(requireAuthentication);
router.get('/me', validateInvitationPagination, listReceivedInvitations);
router.get('/sent', requireEmployer, validateInvitationPagination, listSentInvitations);
router.patch('/:id/response', validateInvitationId, validateInvitationResponse, respondToInvitation);
router.patch('/:id/cancel', validateInvitationId, cancelInvitation);

export default router;
