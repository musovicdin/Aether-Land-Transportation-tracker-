'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('company_memberships', {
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
      user_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onDelete: 'CASCADE',
      },
      role: { type: Sequelize.STRING, allowNull: false, defaultValue: 'viewer' },
      is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      created_at: { type: Sequelize.DATE, allowNull: false },
      updated_at: { type: Sequelize.DATE, allowNull: false },
    });

    await queryInterface.addConstraint('company_memberships', {
      fields: ['company_id', 'user_id'],
      type: 'unique',
      name: 'company_memberships_company_id_user_id_unique',
    });

    await queryInterface.addIndex('company_memberships', ['company_id']);
    await queryInterface.addIndex('company_memberships', ['user_id']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('company_memberships');
  },
};
