import { Op, fn, col, where as sqlWhere } from 'sequelize';

import { sequelize } from '../db/index.js';
import { env } from '../env.js';
import { AppError } from '../lib/errors.js';
import {
  createInvitationToken,
  hashInvitationToken,
  invitationExpiry,
} from '../lib/invitationToken.js';
import { hashPassword } from '../lib/password.js';
import { Company } from '../models/company.js';
import { CompanyMembership, type CompanyRole } from '../models/companyMembership.js';
import { User } from '../models/user.js';
import { UserInvitation } from '../models/userInvitation.js';

export type InvitationView = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: CompanyRole;
  expiresAt: string;
  invitedAt: string;
};

function toView(invitation: UserInvitation): InvitationView {
  return {
    id: invitation.id,
    email: invitation.email,
    firstName: invitation.firstName,
    lastName: invitation.lastName,
    role: invitation.role,
    expiresAt: invitation.expiresAt.toISOString(),
    invitedAt: invitation.createdAt.toISOString(),
  };
}

function emailMatches(column: string, email: string) {
  return sqlWhere(fn('lower', col(column)), email.trim().toLowerCase());
}

export async function listOpenInvitations(companyId: string): Promise<InvitationView[]> {
  const invitations = await UserInvitation.findAll({
    where: {
      companyId,
      acceptedAt: null,
      revokedAt: null,
      expiresAt: { [Op.gt]: new Date() },
    },
    order: [['createdAt', 'DESC']],
  });

  return invitations.map(toView);
}

export async function createInvitation(
  companyId: string,
  invitedByUserId: string,
  input: { email: string; firstName: string; lastName: string; role: CompanyRole },
): Promise<{ invitation: InvitationView; inviteUrl: string }> {
  const email = input.email.trim().toLowerCase();

  return sequelize.transaction(async (tx) => {
    const existingMember = await CompanyMembership.findOne({
      where: { companyId },
      include: [
        {
          model: User,
          as: 'user',
          required: true,
          where: emailMatches('user.email', email),
        },
      ],
      transaction: tx,
    });

    if (existingMember) {
      throw new AppError(409, 'That email already belongs to a member of this company');
    }

    const open = await UserInvitation.findOne({
      where: {
        companyId,
        acceptedAt: null,
        revokedAt: null,
        expiresAt: { [Op.gt]: new Date() },
        [Op.and]: [emailMatches('email', email)],
      },
      transaction: tx,
    });

    if (open) {
      await open.update({ revokedAt: new Date() }, { transaction: tx });
    }

    const { token, hash } = createInvitationToken();

    const invitation = await UserInvitation.create(
      {
        companyId,
        email,
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        role: input.role,
        tokenHash: hash,
        expiresAt: invitationExpiry(),
        invitedByUserId,
      },
      { transaction: tx },
    );

    return {
      invitation: toView(invitation),
      inviteUrl: `${env.CORS_ORIGIN.replace(/\/$/, '')}/accept-invite?token=${token}`,
    };
  });
}

export async function revokeInvitation(companyId: string, invitationId: string): Promise<void> {
  const invitation = await UserInvitation.findOne({
    where: { id: invitationId, companyId },
  });

  if (!invitation) throw new AppError(404, 'Invitation not found');
  if (invitation.acceptedAt) throw new AppError(409, 'That invitation has already been accepted');

  if (!invitation.revokedAt) {
    await invitation.update({ revokedAt: new Date() });
  }
}

export type PublicInvitation = {
  email: string;
  firstName: string;
  lastName: string;
  companyName: string;
  role: CompanyRole;
  requiresPassword: boolean;
};

async function findOpenByToken(token: string): Promise<UserInvitation> {
  const invitation = await UserInvitation.findOne({
    where: { tokenHash: hashInvitationToken(token) },
    include: [{ model: Company, as: 'company', required: true }],
  });

  if (!invitation || !invitation.isOpen || !invitation.company?.isActive) {
    throw new AppError(404, 'This invitation link is invalid or has expired');
  }

  return invitation;
}

export async function peekInvitation(token: string): Promise<PublicInvitation> {
  const invitation = await findOpenByToken(token);

  const existingUser = await User.findOne({
    where: emailMatches('email', invitation.email),
  });

  return {
    email: invitation.email,
    firstName: invitation.firstName,
    lastName: invitation.lastName,
    companyName: invitation.company!.name,
    role: invitation.role,
    requiresPassword: !existingUser,
  };
}

export async function acceptInvitation(
  token: string,
  input: { password?: string },
): Promise<{ companyName: string; email: string }> {
  return sequelize.transaction(async (tx) => {
    const invitation = await UserInvitation.findOne({
      where: { tokenHash: hashInvitationToken(token) },
      include: [{ model: Company, as: 'company', required: true }],
      transaction: tx,
      lock: tx.LOCK.UPDATE,
    });

    if (!invitation || !invitation.isOpen || !invitation.company?.isActive) {
      throw new AppError(404, 'This invitation link is invalid or has expired');
    }

    let user = await User.findOne({
      where: emailMatches('email', invitation.email),
      transaction: tx,
    });

    if (!user) {
      if (!input.password) {
        throw new AppError(400, 'A password is required to create your account');
      }

      user = await User.create(
        {
          email: invitation.email,
          passwordHash: await hashPassword(input.password),
          firstName: invitation.firstName,
          lastName: invitation.lastName,
        },
        { transaction: tx },
      );
    }

    const existing = await CompanyMembership.findOne({
      where: { companyId: invitation.companyId, userId: user.id },
      transaction: tx,
    });

    if (existing) {
      await existing.update({ isActive: true, role: invitation.role }, { transaction: tx });
    } else {
      await CompanyMembership.create(
        { companyId: invitation.companyId, userId: user.id, role: invitation.role },
        { transaction: tx },
      );
    }

    await invitation.update({ acceptedAt: new Date() }, { transaction: tx });

    return { companyName: invitation.company.name, email: user.email };
  });
}
