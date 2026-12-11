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
import type { Driver } from './driver.js';
import type { User } from './user.js';
import type { TransportStop } from './transportStop.js';
import type { Vehicle } from './vehicle.js';

export const TRANSPORT_STATUSES = [
  'draft',
  'planned',
  'ready_for_dispatch',
  'loading',
  'dispatched',
  'in_transit',
  'arrived',
  'unloading',
  'completed',
  'cancelled',
] as const;

export type TransportStatus = (typeof TRANSPORT_STATUSES)[number];

export const TERMINAL_TRANSPORT_STATUSES = ['completed', 'cancelled'] as const;

export function isTerminalStatus(status: TransportStatus): boolean {
  return (TERMINAL_TRANSPORT_STATUSES as readonly string[]).includes(status);
}

export const TRANSPORT_PRIORITIES = ['normal', 'high', 'urgent'] as const;
export type TransportPriority = (typeof TRANSPORT_PRIORITIES)[number];

export class Transport extends Model<
  InferAttributes<Transport>,
  InferCreationAttributes<Transport>
> {
  declare id: CreationOptional<string>;
  declare companyId: ForeignKey<Company['id']>;

  declare reference: string;
  declare externalReference: CreationOptional<string | null>;
  declare description: CreationOptional<string | null>;
  declare priority: CreationOptional<TransportPriority>;
  declare status: CreationOptional<TransportStatus>;

  declare vehicleId: CreationOptional<ForeignKey<Vehicle['id']> | null>;
  declare driverId: CreationOptional<ForeignKey<Driver['id']> | null>;

  declare plannedDepartureAt: CreationOptional<Date | null>;
  declare plannedArrivalAt: CreationOptional<Date | null>;
  declare actualDepartureAt: CreationOptional<Date | null>;
  declare actualArrivalAt: CreationOptional<Date | null>;

  declare cargoDescription: CreationOptional<string | null>;
  declare cargoWeightKg: CreationOptional<string | null>;
  declare cargoQuantity: CreationOptional<string | null>;
  declare cargoUnit: CreationOptional<string | null>;
  declare cargoHandling: CreationOptional<string | null>;

  declare notes: CreationOptional<string | null>;

  declare isDelayed: CreationOptional<boolean>;
  declare delayReason: CreationOptional<string | null>;
  declare hasException: CreationOptional<boolean>;
  declare exceptionReason: CreationOptional<string | null>;
  declare cancellationReason: CreationOptional<string | null>;

  declare createdByUserId: CreationOptional<ForeignKey<User['id']> | null>;

  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare vehicle?: Vehicle | null;
  declare driver?: Driver | null;
  declare stops?: TransportStop[];
}

export function initTransportModel(sequelize: Sequelize): void {
  Transport.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },

      reference: { type: DataTypes.STRING(32), allowNull: false },
      externalReference: { type: DataTypes.STRING(80), allowNull: true },
      description: { type: DataTypes.STRING(200), allowNull: true },
      priority: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'normal',
        validate: { isIn: [[...TRANSPORT_PRIORITIES]] },
      },
      status: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'draft',
        validate: { isIn: [[...TRANSPORT_STATUSES]] },
      },

      vehicleId: { type: DataTypes.UUID, allowNull: true },
      driverId: { type: DataTypes.UUID, allowNull: true },

      plannedDepartureAt: { type: DataTypes.DATE, allowNull: true },
      plannedArrivalAt: { type: DataTypes.DATE, allowNull: true },
      actualDepartureAt: { type: DataTypes.DATE, allowNull: true },
      actualArrivalAt: { type: DataTypes.DATE, allowNull: true },

      cargoDescription: { type: DataTypes.STRING(200), allowNull: true },
      cargoWeightKg: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
      cargoQuantity: { type: DataTypes.DECIMAL(12, 3), allowNull: true },
      cargoUnit: { type: DataTypes.STRING(20), allowNull: true },
      cargoHandling: { type: DataTypes.TEXT, allowNull: true },

      notes: { type: DataTypes.TEXT, allowNull: true },

      isDelayed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      delayReason: { type: DataTypes.TEXT, allowNull: true },
      hasException: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      exceptionReason: { type: DataTypes.TEXT, allowNull: true },
      cancellationReason: { type: DataTypes.TEXT, allowNull: true },

      createdByUserId: { type: DataTypes.UUID, allowNull: true },

      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, modelName: 'Transport', tableName: 'transports' },
  );
}
