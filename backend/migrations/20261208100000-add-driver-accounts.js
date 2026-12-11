'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('drivers', 'user_id', {
      type: Sequelize.UUID,
      allowNull: true,
      references: { model: 'users', key: 'id' },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    });

    await queryInterface.addConstraint('drivers', {
      fields: ['company_id', 'user_id'],
      type: 'unique',
      name: 'drivers_company_id_user_id_unique',
    });

    await queryInterface.addIndex('drivers', ['user_id'], {
      name: 'drivers_user_id_idx',
    });

    await queryInterface.addColumn('users', 'pin_hash', {
      type: Sequelize.STRING,
      allowNull: true,
    });

    await queryInterface.addColumn('users', 'pin_failed_attempts', {
      type: Sequelize.INTEGER,
      allowNull: false,
      defaultValue: 0,
    });

    await queryInterface.addColumn('users', 'pin_locked_until', {
      type: Sequelize.DATE,
      allowNull: true,
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('users', 'pin_locked_until');
    await queryInterface.removeColumn('users', 'pin_failed_attempts');
    await queryInterface.removeColumn('users', 'pin_hash');
    await queryInterface.removeIndex('drivers', 'drivers_user_id_idx');
    await queryInterface.removeConstraint('drivers', 'drivers_company_id_user_id_unique');
    await queryInterface.removeColumn('drivers', 'user_id');
  },
};
