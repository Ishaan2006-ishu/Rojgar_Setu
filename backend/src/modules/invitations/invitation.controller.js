import * as invitationService from './invitation.service.js';

export async function createInvitation(req, res) {
  const invitation = await invitationService.sendInvitation(
    req.user,
    req.params.id,
    req.validatedBody,
  );
  res.status(201).json({ success: true, data: invitation });
}

export async function listReceivedInvitations(req, res) {
  const { items, meta } = await invitationService.listReceivedInvitations(
    req.user,
    req.validatedQuery,
  );
  res.json({ success: true, data: items, meta });
}

function toSentInvitationResponse(invitation) {
  const data = { ...(invitation.toObject?.() ?? invitation) };
  delete data.__v;
  if (data.workerProfile?.userId) {
    const { userId, ...workerProfile } = data.workerProfile;
    data.workerProfile = { ...workerProfile, name: userId.name };
  }
  return data;
}

export async function listSentInvitations(req, res) {
  const { items, meta } = await invitationService.listSentInvitations(
    req.user,
    req.validatedQuery,
  );
  res.json({ success: true, data: items.map(toSentInvitationResponse), meta });
}

export async function respondToInvitation(req, res) {
  const invitation = await invitationService.respondToInvitation(
    req.user,
    req.params.id,
    req.validatedBody.decision,
  );
  res.json({ success: true, data: invitation });
}

export async function cancelInvitation(req, res) {
  const invitation = await invitationService.cancelInvitation(req.user, req.params.id);
  res.json({ success: true, data: invitation });
}
