'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('transport_events', {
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
      event_type: { type: Sequelize.STRING(40), allowNull: false },
      source: { type: Sequelize.STRING(16), allowNull: false, defaultValue: 'manual' },
      user_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onDelete: 'SET NULL',
      },
      location_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'locations', key: 'id' },
        onDelete: 'SET NULL',
      },
      latitude: { type: Sequelize.DECIMAL(9, 6), allowNull: true },
      longitude: { type: Sequelize.DECIMAL(9, 6), allowNull: true },
      metadata: { type: Sequelize.JSONB, allowNull: false, defaultValue: {} },
      occurred_at: { type: Sequelize.DATE, allowNull: false },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.addIndex('transport_events', ['company_id']);
    await queryInterface.addIndex('transport_events', ['transport_id', 'occurred_at']);
    await queryInterface.addIndex('transport_events', ['company_id', 'event_type']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('transport_events');
  },
};
