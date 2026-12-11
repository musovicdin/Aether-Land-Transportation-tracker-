'use strict';

const STATUSES = "'pending', 'submitted', 'confirmed', 'failed'";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('blockchain_anchors', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.literal('gen_random_uuid()'),
        primaryKey: true,
      },
      company_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'companies', key: 'id' },
        onDelete: 'CASCADE',
      },
      transport_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'transports', key: 'id' },
        onDelete: 'CASCADE',
      },
      transport_event_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'transport_events', key: 'id' },
        onDelete: 'CASCADE',
      },

      payload_version: { type: Sequelize.INTEGER, allowNull: false },
      event_hash: { type: Sequelize.STRING(66), allowNull: false },
      transport_ref: { type: Sequelize.STRING(66), allowNull: false },
      event_ref: { type: Sequelize.STRING(66), allowNull: false },

      status: { type: Sequelize.STRING(16), allowNull: false, defaultValue: 'pending' },

      chain_id: { type: Sequelize.INTEGER, allowNull: true },
      contract_address: { type: Sequelize.STRING(42), allowNull: true },
      tx_hash: { type: Sequelize.STRING(66), allowNull: true },
      block_number: { type: Sequelize.BIGINT, allowNull: true },
      block_timestamp: { type: Sequelize.DATE, allowNull: true },

      attempts: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      last_error: { type: Sequelize.TEXT, allowNull: true },

      submitted_at: { type: Sequelize.DATE, allowNull: true },
      confirmed_at: { type: Sequelize.DATE, allowNull: true },

      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.addIndex('blockchain_anchors', ['company_id']);
    await queryInterface.addIndex('blockchain_anchors', ['company_id', 'transport_id']);
    await queryInterface.addIndex('blockchain_anchors', ['transport_event_id'], {
      unique: true,
      name: 'blockchain_anchors_transport_event_id_unique',
    });
    await queryInterface.addIndex('blockchain_anchors', ['status', 'created_at']);

    await queryInterface.addConstraint('blockchain_anchors', {
      type: 'check',
      fields: ['status'],
      name: 'blockchain_anchors_status_check',
      where: Sequelize.literal(`status IN (${STATUSES})`),
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('blockchain_anchors');
  },
};
