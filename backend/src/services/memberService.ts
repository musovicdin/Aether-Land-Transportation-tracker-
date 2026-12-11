import { Op, type Transaction } from 'sequelize';

import { sequelize } from '../db/index.js';
import { AppError } from '../lib/errors.js';
import { CompanyMembership, type CompanyRole } from '../models/companyMembership.js';
import { User } from '../models/user.js';

export type MemberView = {
  membershipId: string;
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  role: CompanyRole;
  isActive: boolean;
  lastLoginAt: string | null;
  joinedAt: string;
};

function toView(membership: CompanyMembership): MemberView {
  const user = membership.user!;
  return {
    membershipId: membership.id,
    userId: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: membership.role,
    isActive: membership.isActive && user.isActive,
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
    joinedAt: membership.createdAt.toISOString(),
  };
}

export async function listMembers(companyId: string): Promise<MemberView[]> {
  const memberships = await CompanyMembership.findAll({
    where: { companyId },
    include: [{ model: User, as: 'user', required: true }],
    order: [
      ['createdAt', 'ASC'],
      [{ model: User, as: 'user' }, 'email', 'ASC'],
    ],
  });

  return memberships.map(toView);
}

async function countOtherActiveAdmins(
  companyId: string,
  excludeMembershipId: string,
  transaction: Transaction,
): Promise<number> {
  return CompanyMembership.count({
    where: {
      companyId,
      role: 'company_admin',
      isActive: true,
      id: { [Op.ne]: excludeMembershipId },
    },
    transaction,
  });
}

export async function updateMember(
  companyId: string,
  actor: { membershipId: string },
  membershipId: string,
  changes: { role?: CompanyRole; isActive?: boolean },
): Promise<MemberView> {
  return sequelize.transaction(async (tx) => {
    const membership = await CompanyMembership.findOne({
      where: { id: membershipId, companyId },
      include: [{ model: User, as: 'user', required: true }],
      transaction: tx,
      lock: tx.LOCK.UPDATE,
    });

    if (!membership) throw new AppError(404, 'Member not found');

    const isSelf = membership.id === actor.membershipId;

    if (isSelf && changes.role !== undefined && changes.role !== membership.role) {
      throw new AppError(409, 'You cannot change your own role');
    }
    if (isSelf && changes.isActive === false) {
      throw new AppError(409, 'You cannot deactivate your own membership');
    }

    const losingAdmin =
      membership.role === 'company_admin' &&
      membership.isActive &&
      ((changes.role !== undefined && changes.role !== 'company_admin') ||
        changes.isActive === false);

    if (losingAdmin) {
      const remaining = await countOtherActiveAdmins(companyId, membership.id, tx);
      if (remaining === 0) {
        throw new AppError(
          409,
          'This is the last active company admin. Promote another member first.',
        );
      }
    }

    await membership.update(
      {
        ...(changes.role !== undefined ? { role: changes.role } : {}),
        ...(changes.isActive !== undefined ? { isActive: changes.isActive } : {}),
      },
      { transaction: tx },
    );

    return toView(membership);
  });
}
