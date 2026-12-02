import { listMatchedJobs, listMatchedWorkers } from './matching.service.js';

export async function getMatchedJobs(req, res) {
  const result = await listMatchedJobs(req.user, req.matchingPagination);
  res.json({ success: true, ...result });
}

export async function getMatchedWorkers(req, res) {
  const result = await listMatchedWorkers(
    req.user,
    req.params.jobId,
    req.matchingPagination,
  );
  res.json({ success: true, ...result });
}
