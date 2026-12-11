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
import type { Location } from './location.js';
import type { Transport } from './transport.js';
import type { TransportStop } from './transportStop.js';
import type { User } from './user.js';

export const TRANSPORT_EVENT_TYPES = [
  'created',
  'updated',
  'status_changed',
  'vehicle_assigned',
  'vehicle_unassigned',
  'driver_assigned',
  'driver_unassigned',
  'delay_reported',
  'delay_cleared',
  'exception_reported',
  'exception_resolved',
  'cancelled',
  'departed',
  'arrived',
  'position_reported',
  'stop_added',
  'stop_removed',
  'stops_reordered',
  'stop_updated',
  'stop_arrived',
  'stop_in_progress',
  'stop_completed',
  'loading_started',
  'loading_completed',
  'unloading_started',
  'unloading_completed',
] as const;

export type TransportEventType = (typeof TRANSPORT_EVENT_TYPES)[number];

export const TRANSPORT_EVENT_SOURCES = ['manual', 'gps'] as const;
export type TransportEventSource = (typeof TRANSPORT_EVENT_SOURCES)[number];

export class TransportEvent extends Model<
  InferAttributes<TransportEvent>,
  InferCreationAttributes<TransportEvent>
> {
  declare id: CreationOptional<string>;
  declare companyId: ForeignKey<Company['id']>;
  declare transportId: ForeignKey<Transport['id']>;
  declare transportStopId: CreationOptional<ForeignKey<TransportStop['id']> | null>;
  declare eventType: TransportEventType;
  declare source: CreationOptional<TransportEventSource>;
  declare userId: CreationOptional<ForeignKey<User['id']> | null>;
  declare locationId: CreationOptional<ForeignKey<Location['id']> | null>;
  declare latitude: CreationOptional<string | null>;
  declare longitude: CreationOptional<string | null>;
  declare metadata: CreationOptional<Record<string, unknown>>;
  declare occurredAt: Date;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare user?: User | null;
  declare transport?: Transport | null;
}

export function initTransportEventModel(sequelize: Sequelize): void {
  TransportEvent.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      eventType: {
        type: DataTypes.STRING(40),
        allowNull: false,
        validate: { isIn: [[...TRANSPORT_EVENT_TYPES]] },
      },
      source: {
        type: DataTypes.STRING(16),
        allowNull: false,
        defaultValue: 'manual',
        validate: { isIn: [[...TRANSPORT_EVENT_SOURCES]] },
      },
      transportStopId: { type: DataTypes.UUID, allowNull: true },
      userId: { type: DataTypes.UUID, allowNull: true },
      locationId: { type: DataTypes.UUID, allowNull: true },
      latitude: { type: DataTypes.DECIMAL(9, 6), allowNull: true },
      longitude: { type: DataTypes.DECIMAL(9, 6), allowNull: true },
      metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      occurredAt: { type: DataTypes.DATE, allowNull: false },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, modelName: 'TransportEvent', tableName: 'transport_events' },
  );
}
