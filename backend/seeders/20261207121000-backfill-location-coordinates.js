'use strict';

const BY_CITY = {
  Sarajevo: [43.8563, 18.4131],
  Zenica: [44.2039, 17.9066],
  Mostar: [43.3438, 17.8078],
  Ilidza: [43.8306, 18.31],
  Tuzla: [44.5382, 18.6761],
  'Banja Luka': [44.7722, 17.191],
  Vienna: [48.2082, 16.3738],
  Graz: [47.0707, 15.4395],
  Linz: [48.3069, 14.2858],
};

module.exports = {
  async up(queryInterface) {
    for (const [city, [latitude, longitude]] of Object.entries(BY_CITY)) {
      await queryInterface.sequelize.query(
        `UPDATE locations
            SET latitude = :latitude, longitude = :longitude, updated_at = NOW()
          WHERE city = :city
            AND latitude IS NULL`,
        { replacements: { city, latitude, longitude } },
      );
    }
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      `UPDATE locations
          SET latitude = NULL, longitude = NULL, updated_at = NOW()
        WHERE city IN (:cities)`,
      { replacements: { cities: Object.keys(BY_CITY) } },
    );
  },
};
