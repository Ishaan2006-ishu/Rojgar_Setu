import { Router } from 'express';
import { requireAuthentication } from '../auth/auth.middleware.js';
import { discoverWorkers, getDiscoverableWorker } from './discovery.controller.js';

const router = Router();

router.get('/workers', requireAuthentication, discoverWorkers);
router.get('/workers/:id', requireAuthentication, getDiscoverableWorker);

export default router;
