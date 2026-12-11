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

export const LOCATION_TYPES = [
  'factory',
  'warehouse',
  'distribution_center',
  'market',
  'customer',
  'other',
] as const;

export type LocationType = (typeof LOCATION_TYPES)[number];

export class Location extends Model<
  InferAttributes<Location>,
  InferCreationAttributes<Location>
> {
  declare id: CreationOptional<string>;
  declare companyId: ForeignKey<Company['id']>;
  declare name: string;
  declare locationType: CreationOptional<LocationType>;
  declare addressLine: string;
  declare city: string;
  declare postalCode: CreationOptional<string | null>;
  declare country: string;
  declare contactName: CreationOptional<string | null>;
  declare contactPhone: CreationOptional<string | null>;
  declare notes: CreationOptional<string | null>;
  declare latitude: CreationOptional<string | null>;
  declare longitude: CreationOptional<string | null>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initLocationModel(sequelize: Sequelize): void {
  Location.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      name: { type: DataTypes.STRING(120), allowNull: false },
      locationType: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'other',
        validate: { isIn: [[...LOCATION_TYPES]] },
      },
      addressLine: { type: DataTypes.STRING(200), allowNull: false },
      city: { type: DataTypes.STRING(120), allowNull: false },
      postalCode: { type: DataTypes.STRING(32), allowNull: true },
      country: { type: DataTypes.STRING(2), allowNull: false },
      contactName: { type: DataTypes.STRING(120), allowNull: true },
      contactPhone: { type: DataTypes.STRING(40), allowNull: true },
      notes: { type: DataTypes.TEXT, allowNull: true },
      latitude: { type: DataTypes.DECIMAL(9, 6), allowNull: true },
      longitude: { type: DataTypes.DECIMAL(9, 6), allowNull: true },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, modelName: 'Location', tableName: 'locations' },
  );
}
