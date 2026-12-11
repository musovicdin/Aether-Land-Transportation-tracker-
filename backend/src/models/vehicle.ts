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

export const VEHICLE_TYPES = ['truck', 'tractor_unit', 'van', 'car', 'other'] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

export const VEHICLE_STATUSES = ['available', 'assigned', 'maintenance', 'inactive'] as const;
export type VehicleStatus = (typeof VEHICLE_STATUSES)[number];

export const USER_SETTABLE_VEHICLE_STATUSES = ['available', 'maintenance', 'inactive'] as const;
export type UserSettableVehicleStatus = (typeof USER_SETTABLE_VEHICLE_STATUSES)[number];

export class Vehicle extends Model<
  InferAttributes<Vehicle>,
  InferCreationAttributes<Vehicle>
> {
  declare id: CreationOptional<string>;
  declare companyId: ForeignKey<Company['id']>;
  declare plate: string;
  declare vehicleType: CreationOptional<VehicleType>;
  declare brand: CreationOptional<string | null>;
  declare model: CreationOptional<string | null>;
  declare capacityWeightKg: CreationOptional<string | null>;
  declare capacityVolumeM3: CreationOptional<string | null>;
  declare status: CreationOptional<VehicleStatus>;
  declare notes: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initVehicleModel(sequelize: Sequelize): void {
  Vehicle.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      plate: { type: DataTypes.STRING(32), allowNull: false },
      vehicleType: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'truck',
        validate: { isIn: [[...VEHICLE_TYPES]] },
      },
      brand: { type: DataTypes.STRING(60), allowNull: true },
      model: { type: DataTypes.STRING(60), allowNull: true },
      capacityWeightKg: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
      capacityVolumeM3: { type: DataTypes.DECIMAL(10, 3), allowNull: true },
      status: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'available',
        validate: { isIn: [[...VEHICLE_STATUSES]] },
      },
      notes: { type: DataTypes.TEXT, allowNull: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, modelName: 'Vehicle', tableName: 'vehicles' },
  );
}
