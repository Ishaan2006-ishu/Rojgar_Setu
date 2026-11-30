import { Router } from 'express';
import { requireAuthentication } from '../auth/auth.middleware.js';
import {
  discoverJobs,
  discoverWorkers,
  getDiscoverableJob,
  getDiscoverableWorker,
} from './discovery.controller.js';
import {
  validateJobDiscoveryQuery,
  validateJobId,
  validateDiscoveryQuery,
  validateWorkerId,
} from './discovery.validator.js';

const router = Router();

router.get(
  '/workers',
  requireAuthentication,
  validateDiscoveryQuery,
  discoverWorkers,
);
router.get(
  '/workers/:id',
  requireAuthentication,
  validateWorkerId,
  getDiscoverableWorker,
);
router.get(
  '/jobs',
  requireAuthentication,
  validateJobDiscoveryQuery,
  discoverJobs,
);
router.get(
  '/jobs/:id',
  requireAuthentication,
  validateJobId,
  getDiscoverableJob,
);

export default router;
