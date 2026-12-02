import { Router } from 'express';
import { requireAuthentication } from '../auth/auth.middleware.js';
import { getMatchedJobs, getMatchedWorkers } from './matching.controller.js';
import {
  validateMatchingJobId,
  validateMatchingPagination,
} from './matching.validator.js';

const router = Router();

router.get('/jobs', requireAuthentication, validateMatchingPagination, getMatchedJobs);
router.get(
  '/workers/:jobId',
  requireAuthentication,
  validateMatchingJobId,
  validateMatchingPagination,
  getMatchedWorkers,
);

export default router;
