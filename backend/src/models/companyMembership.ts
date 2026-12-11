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
import type { User } from './user.js';

export const COMPANY_ROLES = ['company_admin', 'dispatcher', 'viewer', 'driver'] as const;
export type CompanyRole = (typeof COMPANY_ROLES)[number];

export class CompanyMembership extends Model<
  InferAttributes<CompanyMembership>,
  InferCreationAttributes<CompanyMembership>
> {
  declare id: CreationOptional<string>;
  declare companyId: ForeignKey<Company['id']>;
  declare userId: ForeignKey<User['id']>;
  declare role: CreationOptional<CompanyRole>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare company?: NonAttribute<Company>;
  declare user?: NonAttribute<User>;
}

export function initCompanyMembershipModel(sequelize: Sequelize): void {
  CompanyMembership.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      role: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'viewer',
        validate: { isIn: [[...COMPANY_ROLES]] },
      },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, modelName: 'CompanyMembership', tableName: 'company_memberships' },
  );
}
