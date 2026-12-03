import * as applicationService from './application.service.js';

// reviewedBy is the employer's account id, which workers do not need.
function toResponse(application, { forWorker = false } = {}) {
  const data = { ...(application.toObject?.() ?? application) };
  delete data.__v;
  if (forWorker) delete data.reviewedBy;
  if (data.worker?.userId) {
    const { userId, ...worker } = data.worker;
    data.worker = { ...worker, name: userId.name };
  }
  return data;
}

// Worker routes expect req.workerProfile, set by requireWorkerProfile.
export async function applyToRequirement(req, res) {
  const application = await applicationService.applyToRequirement(
    req.user,
    req.workerProfile,
    req.params.id,
    req.validatedBody,
  );
  res.status(201).json({ success: true, data: toResponse(application, { forWorker: true }) });
}

export async function listMyApplications(req, res) {
  const { items, meta } = await applicationService.listWorkerApplications(
    req.workerProfile,
    req.validatedQuery,
  );
  res.json({
    success: true,
    data: items.map((item) => toResponse(item, { forWorker: true })),
    meta,
  });
}

export async function withdrawApplication(req, res) {
  const application = await applicationService.withdrawApplication(
    req.workerProfile,
    req.params.id,
  );
  res.json({ success: true, data: toResponse(application, { forWorker: true }) });
}

export async function listRequirementApplications(req, res) {
  const { items, meta } = await applicationService.listRequirementApplications(
    req.user,
    req.params.id,
    req.validatedQuery,
  );
  res.json({ success: true, data: items.map((item) => toResponse(item)), meta });
}

export async function updateApplicationStatus(req, res) {
  const application = await applicationService.reviewApplication(
    req.user,
    req.params.id,
    req.validatedBody.status,
  );
  res.json({ success: true, data: toResponse(application) });
}
