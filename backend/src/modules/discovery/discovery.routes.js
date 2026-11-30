import { Router } from 'express';
import { requireAuthentication } from '../auth/auth.middleware.js';
import { discoverWorkers, getDiscoverableWorker } from './discovery.controller.js';
import {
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

export default router;
