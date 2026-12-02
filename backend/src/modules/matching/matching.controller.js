import { listMatchedJobs } from './matching.service.js';

export async function getMatchedJobs(req, res) {
  const result = await listMatchedJobs(req.user, req.matchingPagination);
  res.json({ success: true, ...result });
}
