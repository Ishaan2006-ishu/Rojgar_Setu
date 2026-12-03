import { Router } from 'express';
import { requireAuthentication } from '../auth/auth.middleware.js';
import { forbiddenError } from '../requirements/requirement.errors.js';
import { assertEmployer } from '../requirements/requirement.service.js';
import { getWorkerProfileForUser } from '../applications/application.service.js';
import {
  confirmServiceCompletionHandler,
  createHiringHandler,
  getEmployerHiringsHandler,
  getHiringByIdHandler,
  getWorkerHiringsHandler,
  markServiceCompletedHandler,
  reportServiceProblemHandler,
  respondToHiringHandler,
  updateHiringStatusHandler,
} from './hiring.controller.js';
import {
  validateCreateHiring,
  validateHiringId,
  validateReportProblem,
  validateRespondHiring,
  validateUpdateHiringStatus,
} from './hiring.validation.js';

const router = Router();

function requireEmployer(req, res, next) {
  assertEmployer(req.user);
  next();
}

async function requireWorker(req, res, next) {
  if (!req.user?.capabilities?.includes('worker')) {
    throw forbiddenError('Worker capability is required for this action');
  }
  req.workerProfile = await getWorkerProfileForUser(req.user);
  next();
}

router.use(requireAuthentication);

router.post('/', requireEmployer, validateCreateHiring, createHiringHandler);
router.get('/employer', requireEmployer, getEmployerHiringsHandler);
router.get('/worker', requireWorker, getWorkerHiringsHandler);
router.patch('/:id/complete', requireWorker, validateHiringId, markServiceCompletedHandler);
router.patch('/:id/confirm-completion', requireEmployer, validateHiringId, confirmServiceCompletionHandler);
router.post('/:id/dispute', requireEmployer, validateHiringId, validateReportProblem, reportServiceProblemHandler);
router.patch('/:id/respond', requireWorker, validateRespondHiring, respondToHiringHandler);
router.patch('/:id/status', validateUpdateHiringStatus, updateHiringStatusHandler);
router.get('/:id', getHiringByIdHandler);

export default router;
