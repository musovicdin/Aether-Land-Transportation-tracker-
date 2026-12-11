import type { Request, Response } from 'express';

import { authOf } from '../lib/authContext.js';
import { pathParam } from '../lib/requestParams.js';
import * as invitationService from '../services/invitationService.js';
import * as memberService from '../services/memberService.js';

export async function listMembers(req: Request, res: Response) {
  const { companyId } = authOf(req);
  res.json({ data: await memberService.listMembers(companyId) });
}

export async function updateMember(req: Request, res: Response) {
  const { companyId, membershipId } = authOf(req);
  const { role, isActive } = req.body;

  const member = await memberService.updateMember(
    companyId,
    { membershipId },
    pathParam(req, 'membershipId'),
    { role, isActive },
  );

  res.json({ data: member });
}

export async function listInvitations(req: Request, res: Response) {
  const { companyId } = authOf(req);
  res.json({ data: await invitationService.listOpenInvitations(companyId) });
}

export async function createInvitation(req: Request, res: Response) {
  const { companyId, userId } = authOf(req);
  const { email, firstName, lastName, role } = req.body;

  const result = await invitationService.createInvitation(companyId, userId, {
    email,
    firstName,
    lastName,
    role,
  });

  res.status(201).json({ data: result });
}

export async function revokeInvitation(req: Request, res: Response) {
  const { companyId } = authOf(req);
  await invitationService.revokeInvitation(companyId, pathParam(req, 'invitationId'));
  res.status(204).send();
}
