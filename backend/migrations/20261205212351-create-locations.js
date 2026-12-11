'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('locations', {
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
      name: { type: Sequelize.STRING(120), allowNull: false },
      location_type: { type: Sequelize.STRING, allowNull: false, defaultValue: 'other' },
      address_line: { type: Sequelize.STRING(200), allowNull: false },
      city: { type: Sequelize.STRING(120), allowNull: false },
      postal_code: { type: Sequelize.STRING(32), allowNull: true },
      country: { type: Sequelize.STRING(2), allowNull: false },
      contact_name: { type: Sequelize.STRING(120), allowNull: true },
      contact_phone: { type: Sequelize.STRING(40), allowNull: true },
      notes: { type: Sequelize.TEXT, allowNull: true },
      is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.addIndex('locations', {
      name: 'locations_company_id_name_lower_unique',
      fields: ['company_id', Sequelize.fn('lower', Sequelize.col('name'))],
      unique: true,
    });

    await queryInterface.addIndex('locations', ['company_id']);
    await queryInterface.addIndex('locations', ['company_id', 'is_active']);
    await queryInterface.addIndex('locations', ['company_id', 'location_type']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('locations');
  },
};
