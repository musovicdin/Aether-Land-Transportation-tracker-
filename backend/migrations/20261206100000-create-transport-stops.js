'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('transport_stops', {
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
      location_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'locations', key: 'id' },
        onDelete: 'RESTRICT',
      },
      sequence: { type: Sequelize.INTEGER, allowNull: false },
      stop_type: { type: Sequelize.STRING(16), allowNull: false, defaultValue: 'delivery' },
      status: { type: Sequelize.STRING(16), allowNull: false, defaultValue: 'pending' },

      planned_arrival_at: { type: Sequelize.DATE, allowNull: true },
      planned_departure_at: { type: Sequelize.DATE, allowNull: true },
      actual_arrival_at: { type: Sequelize.DATE, allowNull: true },
      actual_departure_at: { type: Sequelize.DATE, allowNull: true },

      notes: { type: Sequelize.TEXT, allowNull: true },

      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.sequelize.query(`
      ALTER TABLE transport_stops
        ADD CONSTRAINT transport_stops_transport_id_sequence_unique
        UNIQUE (transport_id, sequence)
        DEFERRABLE INITIALLY DEFERRED
    `);

    await queryInterface.addIndex('transport_stops', ['company_id']);
    await queryInterface.addIndex('transport_stops', ['transport_id', 'sequence']);
    await queryInterface.addIndex('transport_stops', ['company_id', 'location_id']);

    await queryInterface.addColumn('transport_events', 'transport_stop_id', {
      type: Sequelize.UUID,
      allowNull: true,
      references: { model: 'transport_stops', key: 'id' },
      onDelete: 'SET NULL',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('transport_events', 'transport_stop_id');
    await queryInterface.dropTable('transport_stops');
  },
};
