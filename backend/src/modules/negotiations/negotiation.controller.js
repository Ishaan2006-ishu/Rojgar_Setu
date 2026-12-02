import * as negotiationService from './negotiation.service.js';

function forwardErrors(handler) {
  return async function handleRequest(req, res, next) {
    try {
      await handler(req, res);
    } catch (error) {
      next(error);
    }
  };
}

export const getNegotiationHistoryHandler = forwardErrors(async (req, res) => {
  const history = await negotiationService.getNegotiationHistory(
    req.params.hiringId,
    req.user.id,
  );
  res.status(200).json({ success: true, data: history });
});

export const submitCounterofferHandler = forwardErrors(async (req, res) => {
  const offer = await negotiationService.submitCounteroffer(
    req.params.hiringId,
    req.user.id,
    req.validatedBody,
  );
  res.status(201).json({ success: true, data: offer });
});

export const respondToOfferHandler = forwardErrors(async (req, res) => {
  const offer = await negotiationService.respondToOffer(
    req.params.offerId,
    req.user.id,
    req.validatedBody.decision,
  );
  res.status(200).json({ success: true, data: offer });
});
