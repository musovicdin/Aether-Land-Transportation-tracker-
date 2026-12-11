'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('vehicles', {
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
      plate: { type: Sequelize.STRING(32), allowNull: false },
      vehicle_type: { type: Sequelize.STRING, allowNull: false, defaultValue: 'truck' },
      brand: { type: Sequelize.STRING(60), allowNull: true },
      model: { type: Sequelize.STRING(60), allowNull: true },
      capacity_weight_kg: { type: Sequelize.DECIMAL(10, 2), allowNull: true },
      capacity_volume_m3: { type: Sequelize.DECIMAL(10, 3), allowNull: true },
      status: { type: Sequelize.STRING, allowNull: false, defaultValue: 'available' },
      notes: { type: Sequelize.TEXT, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.addIndex('vehicles', {
      name: 'vehicles_company_id_plate_lower_unique',
      fields: ['company_id', Sequelize.fn('lower', Sequelize.col('plate'))],
      unique: true,
    });

    await queryInterface.addIndex('vehicles', ['company_id']);
    await queryInterface.addIndex('vehicles', ['company_id', 'status']);
    await queryInterface.addIndex('vehicles', ['company_id', 'vehicle_type']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('vehicles');
  },
};
