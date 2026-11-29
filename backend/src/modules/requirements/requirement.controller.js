import * as requirementService from './requirement.service.js';

export async function createRequirement(req, res) {
  const requirement = await requirementService.createRequirement(req.user, req.validatedBody);
  res.status(201).json({ success: true, data: requirement });
}

export async function listOpenRequirements(req, res) {
  const { items, meta } = await requirementService.listOpenRequirements(req.validatedQuery);
  res.json({ success: true, data: items, meta });
}

export async function listMyRequirements(req, res) {
  const { items, meta } = await requirementService.listEmployerRequirements(
    req.user,
    req.validatedQuery,
  );
  res.json({ success: true, data: items, meta });
}

export async function getRequirement(req, res) {
  const requirement = await requirementService.getRequirementById(req.user, req.params.id);
  res.json({ success: true, data: requirement });
}

export async function updateRequirement(req, res) {
  const requirement = await requirementService.updateRequirement(
    req.user,
    req.params.id,
    req.validatedBody,
  );
  res.json({ success: true, data: requirement });
}

export async function closeRequirement(req, res) {
  const requirement = await requirementService.closeRequirement(
    req.user,
    req.params.id,
    req.validatedBody,
  );
  res.json({ success: true, data: requirement });
}
