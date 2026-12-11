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
import type { Transport } from './transport.js';
import type { TransportStop } from './transportStop.js';
import type { User } from './user.js';

export const DELIVERY_DISCREPANCY_TYPES = ['damaged', 'missing', 'excess', 'other'] as const;
export type DeliveryDiscrepancyType = (typeof DELIVERY_DISCREPANCY_TYPES)[number];

export class UnloadingRecord extends Model<
  InferAttributes<UnloadingRecord>,
  InferCreationAttributes<UnloadingRecord>
> {
  declare id: CreationOptional<string>;
  declare companyId: ForeignKey<Company['id']>;
  declare transportId: ForeignKey<Transport['id']>;
  declare transportStopId: ForeignKey<TransportStop['id']>;

  declare startedAt: Date;
  declare completedAt: CreationOptional<Date | null>;

  declare responsibleUserId: ForeignKey<User['id']>;

  declare weightKg: CreationOptional<string | null>;
  declare quantity: CreationOptional<string | null>;
  declare quantityUnit: CreationOptional<string | null>;

  declare confirmed: CreationOptional<boolean>;
  declare notes: CreationOptional<string | null>;

  declare discrepancyType: CreationOptional<DeliveryDiscrepancyType | null>;
  declare discrepancyNotes: CreationOptional<string | null>;

  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare responsible?: User | null;
  declare transport?: Transport | null;
  declare stop?: TransportStop | null;
}

export function initUnloadingRecordModel(sequelize: Sequelize): void {
  UnloadingRecord.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      startedAt: { type: DataTypes.DATE, allowNull: false },
      completedAt: { type: DataTypes.DATE, allowNull: true },
      responsibleUserId: { type: DataTypes.UUID, allowNull: false },
      weightKg: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
      quantity: { type: DataTypes.DECIMAL(12, 3), allowNull: true },
      quantityUnit: { type: DataTypes.STRING(20), allowNull: true },
      confirmed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      notes: { type: DataTypes.TEXT, allowNull: true },
      discrepancyType: {
        type: DataTypes.STRING(16),
        allowNull: true,
        validate: { isIn: [[...DELIVERY_DISCREPANCY_TYPES]] },
      },
      discrepancyNotes: { type: DataTypes.TEXT, allowNull: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, modelName: 'UnloadingRecord', tableName: 'unloading_records' },
  );
}
