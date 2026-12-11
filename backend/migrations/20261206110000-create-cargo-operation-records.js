'use strict';

function sharedColumns(Sequelize) {
  return {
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
    transport_stop_id: {
      type: Sequelize.UUID,
      allowNull: false,
      references: { model: 'transport_stops', key: 'id' },
      onDelete: 'CASCADE',
    },

    started_at: { type: Sequelize.DATE, allowNull: false },
    completed_at: { type: Sequelize.DATE, allowNull: true },

    responsible_user_id: {
      type: Sequelize.UUID,
      allowNull: false,
      references: { model: 'users', key: 'id' },
      onDelete: 'RESTRICT',
    },

    weight_kg: { type: Sequelize.DECIMAL(10, 2), allowNull: true },
    quantity: { type: Sequelize.DECIMAL(12, 3), allowNull: true },
    quantity_unit: { type: Sequelize.STRING(20), allowNull: true },

    confirmed: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
    notes: { type: Sequelize.TEXT, allowNull: true },

    created_at: { type: Sequelize.DATE, allowNull: false },
    updated_at: { type: Sequelize.DATE, allowNull: false },
  };
}

async function addSharedIndexes(queryInterface, table) {
  await queryInterface.addIndex(table, ['company_id']);
  await queryInterface.addIndex(table, ['company_id', 'transport_id']);
  await queryInterface.addIndex(table, ['transport_stop_id'], {
    unique: true,
    name: `${table}_transport_stop_id_unique`,
  });
  await queryInterface.addIndex(table, ['company_id', 'completed_at']);
}

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('loading_records', sharedColumns(Sequelize));
    await addSharedIndexes(queryInterface, 'loading_records');

    await queryInterface.createTable('unloading_records', {
      ...sharedColumns(Sequelize),
      discrepancy_type: { type: Sequelize.STRING(16), allowNull: true },
      discrepancy_notes: { type: Sequelize.TEXT, allowNull: true },
    });
    await addSharedIndexes(queryInterface, 'unloading_records');
    await queryInterface.addIndex('unloading_records', ['company_id', 'discrepancy_type']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('unloading_records');
    await queryInterface.dropTable('loading_records');
  },
};
