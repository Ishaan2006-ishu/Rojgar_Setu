import { Router } from 'express';
import { requireAuthentication } from '../auth/auth.middleware.js';
import {
  closeRequirement,
  createRequirement,
  getRequirement,
  listMyRequirements,
  listOpenRequirements,
  updateRequirement,
} from './requirement.controller.js';
import { assertEmployer } from './requirement.service.js';
import {
  validateCloseRequirement,
  validateCreateRequirement,
  validateListMyQuery,
  validateListOpenQuery,
  validateRequirementId,
  validateUpdateRequirement,
} from './requirement.validator.js';

const router = Router();

// Checked before body validation so non-employers get 403, not 400.
function requireEmployer(req, res, next) {
  assertEmployer(req.user);
  next();
}

router.use(requireAuthentication);

router.post('/', requireEmployer, validateCreateRequirement, createRequirement);
router.get('/', validateListOpenQuery, listOpenRequirements);
// Must stay above '/:id' so "my" is not treated as an id.
router.get('/my', requireEmployer, validateListMyQuery, listMyRequirements);
router.get('/:id', validateRequirementId, getRequirement);
router.patch('/:id', requireEmployer, validateRequirementId, validateUpdateRequirement, updateRequirement);
router.patch('/:id/close', requireEmployer, validateRequirementId, validateCloseRequirement, closeRequirement);

export default router;
