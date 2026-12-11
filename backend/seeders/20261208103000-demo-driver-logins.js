'use strict';

const { randomUUID } = require('node:crypto');
const { hash } = require('@node-rs/argon2');

const DRIVERS = [
  { lastName: 'Delic', company: 'northwind', email: 'jasmin.delic@northwind.test', pin: '246810' },
  { lastName: 'Kovac', company: 'northwind', email: 'davor.kovac@northwind.test', pin: '246810' },
  { lastName: 'Gruber', company: 'meridian', email: 'lukas.gruber@meridian.test', pin: '135791' },
];

module.exports = {
  async up(queryInterface) {
    const now = new Date();

    for (const entry of DRIVERS) {
      const [[company]] = await queryInterface.sequelize.query(
        'SELECT id FROM companies WHERE slug = :slug',
        { replacements: { slug: entry.company } },
      );

      if (!company) continue;

      const [[driver]] = await queryInterface.sequelize.query(
        `SELECT id, first_name, last_name FROM drivers
         WHERE company_id = :companyId AND last_name = :lastName AND user_id IS NULL`,
        { replacements: { companyId: company.id, lastName: entry.lastName } },
      );

      if (!driver) continue;

      const userId = randomUUID();

      await queryInterface.bulkInsert('users', [
        {
          id: userId,
          email: entry.email,
          password_hash: await hash(randomUUID() + randomUUID()),
          pin_hash: await hash(entry.pin),
          pin_failed_attempts: 0,
          pin_locked_until: null,
          first_name: driver.first_name,
          last_name: driver.last_name,
          is_active: true,
          is_platform_admin: false,
          created_at: now,
          updated_at: now,
        },
      ]);

      await queryInterface.bulkInsert('company_memberships', [
        {
          id: randomUUID(),
          company_id: company.id,
          user_id: userId,
          role: 'driver',
          is_active: true,
          created_at: now,
          updated_at: now,
        },
      ]);

      await queryInterface.sequelize.query(
        'UPDATE drivers SET user_id = :userId, email = :email, updated_at = :now WHERE id = :id',
        { replacements: { userId, email: entry.email, now, id: driver.id } },
      );
    }
  },

  async down(queryInterface) {
    const emails = DRIVERS.map((entry) => entry.email);

    await queryInterface.sequelize.query(
      'UPDATE drivers SET user_id = NULL WHERE user_id IN (SELECT id FROM users WHERE email IN (:emails))',
      { replacements: { emails } },
    );
    await queryInterface.sequelize.query(
      'DELETE FROM company_memberships WHERE user_id IN (SELECT id FROM users WHERE email IN (:emails))',
      { replacements: { emails } },
    );
    await queryInterface.bulkDelete('users', { email: emails });
  },
};
