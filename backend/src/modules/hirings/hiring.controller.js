import * as hiringService from './hiring.service.js';

function forwardErrors(handler) {
  return async function handleRequest(req, res, next) {
    try {
      await handler(req, res);
    } catch (error) {
      next(error);
    }
  };
}

export const createHiringHandler = forwardErrors(async (req, res) => {
  const hiring = await hiringService.createHiring(req.user.id, req.body);
  res.status(201).json({ success: true, data: hiring });
});

export const getEmployerHiringsHandler = forwardErrors(async (req, res) => {
  const { items, meta } = await hiringService.getEmployerHirings(req.user.id, req.query);
  res.status(200).json({ success: true, data: items, meta });
});

export const getWorkerHiringsHandler = forwardErrors(async (req, res) => {
  const { items, meta } = await hiringService.getWorkerHirings(req.user.id, req.query);
  res.status(200).json({ success: true, data: items, meta });
});

export const getHiringByIdHandler = forwardErrors(async (req, res) => {
  const hiring = await hiringService.getHiringById(req.params.id, req.user.id);
  res.status(200).json({ success: true, data: hiring });
});

export const respondToHiringHandler = forwardErrors(async (req, res) => {
  const responseBody = req.validatedBody ?? req.body;
  const decision = responseBody.status ?? responseBody.action ?? responseBody.decision;
  const hiring = await hiringService.respondToHiring(
    req.params.id,
    req.user.id,
    decision,
  );
  res.status(200).json({ success: true, data: hiring });
});

export const updateHiringStatusHandler = forwardErrors(async (req, res) => {
  const hiring = await hiringService.updateHiringStatus(
    req.params.id,
    req.user.id,
    req.body.status,
  );
  res.status(200).json({ success: true, data: hiring });
});

export const markServiceCompletedHandler = forwardErrors(async (req, res) => {
  const hiring = await hiringService.markServiceCompleted(req.params.id, req.user.id);
  res.status(200).json({ success: true, data: hiring });
});

export const confirmServiceCompletionHandler = forwardErrors(async (req, res) => {
  const hiring = await hiringService.confirmServiceCompletion(req.params.id, req.user.id);
  res.status(200).json({ success: true, data: hiring });
});

export const reportServiceProblemHandler = forwardErrors(async (req, res) => {
  const hiring = await hiringService.reportServiceProblem(
    req.params.id,
    req.user.id,
    req.validatedBody.description,
  );
  res.status(200).json({ success: true, data: hiring });
});
