import { Router } from 'express';
import { z } from 'zod';

import * as memberController from '../controllers/memberController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import { COMPANY_ROLES } from '../models/companyMembership.js';

const OFFICE_ROLES = COMPANY_ROLES.filter((value) => value !== 'driver') as Exclude<
  (typeof COMPANY_ROLES)[number],
  'driver'
>[];

const role = z.enum(OFFICE_ROLES as [string, ...string[]]);

const updateMemberSchema = z.object({
  params: z.object({ membershipId: z.uuid() }),
  body: z
    .object({ role, isActive: z.boolean() })
    .partial()
    .refine((body) => Object.keys(body).length > 0, {
      message: 'Provide at least one field to update',
    }),
});

const inviteSchema = z.object({
  body: z.object({
    email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
    firstName: z.string().trim().min(1, 'First name is required').max(80),
    lastName: z.string().trim().min(1, 'Last name is required').max(80),
    role,
  }),
});

const revokeSchema = z.object({
  params: z.object({ invitationId: z.uuid() }),
});

export const memberRouter = Router();

memberRouter.use(requireAuth, requireRole('company_admin'));

memberRouter.get('/', memberController.listMembers);
memberRouter.patch('/:membershipId', validate(updateMemberSchema), memberController.updateMember);

memberRouter.get('/invitations', memberController.listInvitations);
memberRouter.post('/invitations', validate(inviteSchema), memberController.createInvitation);
memberRouter.delete(
  '/invitations/:invitationId',
  validate(revokeSchema),
  memberController.revokeInvitation,
);
