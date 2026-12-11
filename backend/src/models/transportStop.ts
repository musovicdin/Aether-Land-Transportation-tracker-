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
import type { LoadingRecord } from './loadingRecord.js';
import type { Location } from './location.js';
import type { Transport } from './transport.js';
import type { UnloadingRecord } from './unloadingRecord.js';

export const STOP_TYPES = ['pickup', 'delivery', 'both'] as const;
export type StopType = (typeof STOP_TYPES)[number];

export const STOP_STATUSES = ['pending', 'arrived', 'in_progress', 'completed'] as const;
export type StopStatus = (typeof STOP_STATUSES)[number];

export class TransportStop extends Model<
  InferAttributes<TransportStop>,
  InferCreationAttributes<TransportStop>
> {
  declare id: CreationOptional<string>;
  declare companyId: ForeignKey<Company['id']>;
  declare transportId: ForeignKey<Transport['id']>;
  declare locationId: ForeignKey<Location['id']>;
  declare sequence: number;
  declare stopType: CreationOptional<StopType>;
  declare status: CreationOptional<StopStatus>;

  declare plannedArrivalAt: CreationOptional<Date | null>;
  declare plannedDepartureAt: CreationOptional<Date | null>;
  declare actualArrivalAt: CreationOptional<Date | null>;
  declare actualDepartureAt: CreationOptional<Date | null>;

  declare notes: CreationOptional<string | null>;

  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare location?: Location | null;
  declare loading?: LoadingRecord | null;
  declare unloading?: UnloadingRecord | null;
}

export function initTransportStopModel(sequelize: Sequelize): void {
  TransportStop.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      sequence: { type: DataTypes.INTEGER, allowNull: false },
      stopType: {
        type: DataTypes.STRING(16),
        allowNull: false,
        defaultValue: 'delivery',
        validate: { isIn: [[...STOP_TYPES]] },
      },
      status: {
        type: DataTypes.STRING(16),
        allowNull: false,
        defaultValue: 'pending',
        validate: { isIn: [[...STOP_STATUSES]] },
      },
      plannedArrivalAt: { type: DataTypes.DATE, allowNull: true },
      plannedDepartureAt: { type: DataTypes.DATE, allowNull: true },
      actualArrivalAt: { type: DataTypes.DATE, allowNull: true },
      actualDepartureAt: { type: DataTypes.DATE, allowNull: true },
      notes: { type: DataTypes.TEXT, allowNull: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, modelName: 'TransportStop', tableName: 'transport_stops' },
  );
}
