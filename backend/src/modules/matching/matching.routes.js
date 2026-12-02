import { Router } from 'express';
import { requireAuthentication } from '../auth/auth.middleware.js';
import { getMatchedJobs } from './matching.controller.js';
import { validateMatchingPagination } from './matching.validator.js';

const router = Router();

router.get('/jobs', requireAuthentication, validateMatchingPagination, getMatchedJobs);

export default router;
