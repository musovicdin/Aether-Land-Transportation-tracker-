'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('drivers', {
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
      first_name: { type: Sequelize.STRING(80), allowNull: false },
      last_name: { type: Sequelize.STRING(80), allowNull: false },
      phone: { type: Sequelize.STRING(40), allowNull: false },
      email: { type: Sequelize.STRING(160), allowNull: true },
      licence_number: { type: Sequelize.STRING(40), allowNull: false },
      licence_category: { type: Sequelize.STRING(40), allowNull: false },
      licence_expires_on: { type: Sequelize.DATEONLY, allowNull: false },
      status: { type: Sequelize.STRING, allowNull: false, defaultValue: 'available' },
      notes: { type: Sequelize.TEXT, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.addIndex('drivers', {
      name: 'drivers_company_id_licence_number_lower_unique',
      fields: ['company_id', Sequelize.fn('lower', Sequelize.col('licence_number'))],
      unique: true,
    });

    await queryInterface.addIndex('drivers', ['company_id']);
    await queryInterface.addIndex('drivers', ['company_id', 'status']);
    await queryInterface.addIndex('drivers', ['company_id', 'licence_expires_on']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('drivers');
  },
};
