import { Router } from 'express';
import { requireAuthentication } from '../auth/auth.middleware.js';
import { assertEmployer } from '../requirements/requirement.service.js';
import { validateRequirementId } from '../requirements/requirement.validator.js';
import {
  applyToRequirement,
  listMyApplications,
  listRequirementApplications,
  updateApplicationStatus,
  withdrawApplication,
} from './application.controller.js';
import { getWorkerProfileForUser } from './application.service.js';
import {
  validateApplicationId,
  validateApply,
  validateListQuery,
  validateStatusUpdate,
  validateWithdraw,
} from './application.validator.js';

// Both checks run before input validation, so callers without access get 403,
// not 400.
async function requireWorkerProfile(req, res, next) {
  req.workerProfile = await getWorkerProfileForUser(req.user);
  next();
}

function requireEmployer(req, res, next) {
  assertEmployer(req.user);
  next();
}

// Mounted under /api/requirements. Middleware is set per route (no router.use)
// so requests for other requirement routes pass straight through.
export const requirementApplicationRoutes = Router();

requirementApplicationRoutes.post(
  '/:id/applications',
  requireAuthentication,
  requireWorkerProfile,
  validateRequirementId,
  validateApply,
  applyToRequirement,
);
requirementApplicationRoutes.get(
  '/:id/applications',
  requireAuthentication,
  requireEmployer,
  validateRequirementId,
  validateListQuery,
  listRequirementApplications,
);

// Mounted under /api/applications.
const router = Router();

router.use(requireAuthentication);

// Must stay above the '/:id' routes so "me" is never treated as an id.
router.get('/me', requireWorkerProfile, validateListQuery, listMyApplications);
router.post('/:id/withdraw', requireWorkerProfile, validateApplicationId, validateWithdraw, withdrawApplication);
router.patch('/:id/status', requireEmployer, validateApplicationId, validateStatusUpdate, updateApplicationStatus);

export default router;
