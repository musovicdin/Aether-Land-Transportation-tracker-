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
import type { TransportEvent } from './transportEvent.js';

export const ANCHOR_STATUSES = ['pending', 'submitted', 'confirmed', 'failed'] as const;
export type AnchorStatus = (typeof ANCHOR_STATUSES)[number];

export class BlockchainAnchor extends Model<
  InferAttributes<BlockchainAnchor>,
  InferCreationAttributes<BlockchainAnchor>
> {
  declare id: CreationOptional<string>;
  declare companyId: ForeignKey<Company['id']>;
  declare transportId: ForeignKey<Transport['id']>;
  declare transportEventId: ForeignKey<TransportEvent['id']>;

  declare payloadVersion: number;
  declare eventHash: string;
  declare transportRef: string;
  declare eventRef: string;

  declare status: CreationOptional<AnchorStatus>;

  declare chainId: CreationOptional<number | null>;
  declare contractAddress: CreationOptional<string | null>;
  declare txHash: CreationOptional<string | null>;
  declare blockNumber: CreationOptional<string | null>;
  declare blockTimestamp: CreationOptional<Date | null>;

  declare attempts: CreationOptional<number>;
  declare lastError: CreationOptional<string | null>;

  declare submittedAt: CreationOptional<Date | null>;
  declare confirmedAt: CreationOptional<Date | null>;

  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare event?: TransportEvent | null;
}

export function initBlockchainAnchorModel(sequelize: Sequelize): void {
  BlockchainAnchor.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      payloadVersion: { type: DataTypes.INTEGER, allowNull: false },
      eventHash: { type: DataTypes.STRING(66), allowNull: false },
      transportRef: { type: DataTypes.STRING(66), allowNull: false },
      eventRef: { type: DataTypes.STRING(66), allowNull: false },
      status: {
        type: DataTypes.STRING(16),
        allowNull: false,
        defaultValue: 'pending',
        validate: { isIn: [[...ANCHOR_STATUSES]] },
      },
      chainId: { type: DataTypes.INTEGER, allowNull: true },
      contractAddress: { type: DataTypes.STRING(42), allowNull: true },
      txHash: { type: DataTypes.STRING(66), allowNull: true },
      blockNumber: { type: DataTypes.BIGINT, allowNull: true },
      blockTimestamp: { type: DataTypes.DATE, allowNull: true },
      attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      lastError: { type: DataTypes.TEXT, allowNull: true },
      submittedAt: { type: DataTypes.DATE, allowNull: true },
      confirmedAt: { type: DataTypes.DATE, allowNull: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    { sequelize, modelName: 'BlockchainAnchor', tableName: 'blockchain_anchors' },
  );
}
