'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('locations', 'latitude', {
      type: Sequelize.DECIMAL(9, 6),
      allowNull: true,
    });
    await queryInterface.addColumn('locations', 'longitude', {
      type: Sequelize.DECIMAL(9, 6),
      allowNull: true,
    });

    await queryInterface.addConstraint('locations', {
      type: 'check',
      fields: ['latitude'],
      name: 'locations_latitude_range_check',
      where: Sequelize.literal('latitude IS NULL OR (latitude >= -90 AND latitude <= 90)'),
    });
    await queryInterface.addConstraint('locations', {
      type: 'check',
      fields: ['longitude'],
      name: 'locations_longitude_range_check',
      where: Sequelize.literal('longitude IS NULL OR (longitude >= -180 AND longitude <= 180)'),
    });

    await queryInterface.addConstraint('locations', {
      type: 'check',
      fields: ['latitude', 'longitude'],
      name: 'locations_coordinates_paired_check',
      where: Sequelize.literal('(latitude IS NULL) = (longitude IS NULL)'),
    });
  },

  async down(queryInterface) {
    await queryInterface.removeConstraint('locations', 'locations_coordinates_paired_check');
    await queryInterface.removeConstraint('locations', 'locations_longitude_range_check');
    await queryInterface.removeConstraint('locations', 'locations_latitude_range_check');
    await queryInterface.removeColumn('locations', 'longitude');
    await queryInterface.removeColumn('locations', 'latitude');
  },
};
