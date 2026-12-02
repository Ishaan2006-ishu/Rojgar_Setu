import { Router } from 'express';
import { requireAuthentication } from '../auth/auth.middleware.js';
import {
  getNegotiationHistoryHandler,
  respondToOfferHandler,
  submitCounterofferHandler,
} from './negotiation.controller.js';
import {
  validateCounteroffer,
  validateHiringId,
  validateOfferId,
  validateRespondOffer,
} from './negotiation.validation.js';

const router = Router();

router.use(requireAuthentication);
router.get('/:hiringId', validateHiringId, getNegotiationHistoryHandler);
router.get('/:hiringId/history', validateHiringId, getNegotiationHistoryHandler);
router.post('/:hiringId/offers', validateHiringId, validateCounteroffer, submitCounterofferHandler);
router.patch(
  '/offers/:offerId/respond',
  validateOfferId,
  validateRespondOffer,
  respondToOfferHandler,
);

export default router;
