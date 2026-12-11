import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type NonAttribute,
  type Sequelize,
} from 'sequelize';

import type { Company } from './company.js';
import { COMPANY_ROLES, type CompanyRole } from './companyMembership.js';
import type { User } from './user.js';

export class UserInvitation extends Model<
  InferAttributes<UserInvitation>,
  InferCreationAttributes<UserInvitation>
> {
  declare id: CreationOptional<string>;
  declare companyId: ForeignKey<Company['id']>;
  declare email: string;
  declare role: CreationOptional<CompanyRole>;
  declare firstName: string;
  declare lastName: string;
  declare tokenHash: string;
  declare expiresAt: Date;
  declare acceptedAt: CreationOptional<Date | null>;
  declare revokedAt: CreationOptional<Date | null>;
  declare invitedByUserId: CreationOptional<ForeignKey<User['id']> | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare company?: NonAttribute<Company>;
  declare invitedBy?: NonAttribute<User>;

  get isOpen(): NonAttribute<boolean> {
    return !this.acceptedAt && !this.revokedAt && this.expiresAt.getTime() > Date.now();
  }
}

export function initUserInvitationModel(sequelize: Sequelize): void {
  UserInvitation.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      email: { type: DataTypes.STRING, allowNull: false },
      role: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'viewer',
        validate: { isIn: [[...COMPANY_ROLES]] },
      },
      firstName: { type: DataTypes.STRING, allowNull: false },
      lastName: { type: DataTypes.STRING, allowNull: false },
      tokenHash: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      expiresAt: { type: DataTypes.DATE, allowNull: false },
      acceptedAt: { type: DataTypes.DATE, allowNull: true },
      revokedAt: { type: DataTypes.DATE, allowNull: true },
      invitedByUserId: { type: DataTypes.UUID, allowNull: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, modelName: 'UserInvitation', tableName: 'user_invitations' },
  );
}
