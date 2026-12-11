import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';

import type { Company } from './company.js';
import type { User } from './user.js';

export const DRIVER_STATUSES = ['available', 'assigned', 'on_leave', 'inactive'] as const;
export type DriverStatus = (typeof DRIVER_STATUSES)[number];

export const USER_SETTABLE_DRIVER_STATUSES = ['available', 'on_leave', 'inactive'] as const;
export type UserSettableDriverStatus = (typeof USER_SETTABLE_DRIVER_STATUSES)[number];

export const LICENCE_EXPIRY_WARNING_DAYS = 30;

export class Driver extends Model<InferAttributes<Driver>, InferCreationAttributes<Driver>> {
  declare id: CreationOptional<string>;
  declare companyId: ForeignKey<Company['id']>;
  declare firstName: string;
  declare lastName: string;
  declare phone: string;
  declare email: CreationOptional<string | null>;
  declare licenceNumber: string;
  declare licenceCategory: string;
  declare licenceExpiresOn: string;
  declare status: CreationOptional<DriverStatus>;
  declare notes: CreationOptional<string | null>;
  declare userId: CreationOptional<ForeignKey<User['id']> | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initDriverModel(sequelize: Sequelize): void {
  Driver.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      firstName: { type: DataTypes.STRING(80), allowNull: false },
      lastName: { type: DataTypes.STRING(80), allowNull: false },
      phone: { type: DataTypes.STRING(40), allowNull: false },
      email: { type: DataTypes.STRING(160), allowNull: true },
      licenceNumber: { type: DataTypes.STRING(40), allowNull: false },
      licenceCategory: { type: DataTypes.STRING(40), allowNull: false },
      licenceExpiresOn: { type: DataTypes.DATEONLY, allowNull: false },
      status: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'available',
        validate: { isIn: [[...DRIVER_STATUSES]] },
      },
      notes: { type: DataTypes.TEXT, allowNull: true },
      userId: { type: DataTypes.UUID, allowNull: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, modelName: 'Driver', tableName: 'drivers' },
  );
}
