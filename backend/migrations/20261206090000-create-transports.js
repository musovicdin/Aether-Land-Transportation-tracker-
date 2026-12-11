'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('transports', {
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

      reference: { type: Sequelize.STRING(32), allowNull: false },
      external_reference: { type: Sequelize.STRING(80), allowNull: true },
      description: { type: Sequelize.STRING(200), allowNull: true },
      priority: { type: Sequelize.STRING, allowNull: false, defaultValue: 'normal' },
      status: { type: Sequelize.STRING, allowNull: false, defaultValue: 'draft' },

      vehicle_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'vehicles', key: 'id' },
        onDelete: 'SET NULL',
      },
      driver_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'drivers', key: 'id' },
        onDelete: 'SET NULL',
      },

      planned_departure_at: { type: Sequelize.DATE, allowNull: true },
      planned_arrival_at: { type: Sequelize.DATE, allowNull: true },
      actual_departure_at: { type: Sequelize.DATE, allowNull: true },
      actual_arrival_at: { type: Sequelize.DATE, allowNull: true },

      cargo_description: { type: Sequelize.STRING(200), allowNull: true },
      cargo_weight_kg: { type: Sequelize.DECIMAL(10, 2), allowNull: true },
      cargo_quantity: { type: Sequelize.DECIMAL(12, 3), allowNull: true },
      cargo_unit: { type: Sequelize.STRING(20), allowNull: true },
      cargo_handling: { type: Sequelize.TEXT, allowNull: true },

      notes: { type: Sequelize.TEXT, allowNull: true },

      is_delayed: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      delay_reason: { type: Sequelize.TEXT, allowNull: true },
      has_exception: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
      exception_reason: { type: Sequelize.TEXT, allowNull: true },
      cancellation_reason: { type: Sequelize.TEXT, allowNull: true },

      created_by_user_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onDelete: 'SET NULL',
      },

      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.addIndex('transports', {
      name: 'transports_company_id_reference_lower_unique',
      fields: ['company_id', Sequelize.fn('lower', Sequelize.col('reference'))],
      unique: true,
    });

    await queryInterface.addIndex('transports', ['company_id']);
    await queryInterface.addIndex('transports', ['company_id', 'status']);
    await queryInterface.addIndex('transports', ['company_id', 'planned_departure_at']);
    await queryInterface.addIndex('transports', ['company_id', 'vehicle_id']);
    await queryInterface.addIndex('transports', ['company_id', 'driver_id']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('transports');
  },
};
