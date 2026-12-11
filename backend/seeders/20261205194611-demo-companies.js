'use strict';

const { randomUUID } = require('node:crypto');

const { hash } = require('@node-rs/argon2');
const { Op } = require('sequelize');

const PASSWORD = 'Password123!';

const COMPANIES = [
  {
    name: 'Northwind Logistics',
    slug: 'northwind',
    timezone: 'Europe/Sarajevo',
    users: [
      { email: 'admin@northwind.test', firstName: 'Amina', lastName: 'Hodzic', role: 'company_admin' },
      { email: 'dispatcher@northwind.test', firstName: 'Davor', lastName: 'Kovac', role: 'dispatcher' },
      { email: 'viewer@northwind.test', firstName: 'Vera', lastName: 'Simic', role: 'viewer' },
    ],
  },
  {
    name: 'Meridian Transport',
    slug: 'meridian',
    timezone: 'Europe/Vienna',
    users: [
      { email: 'admin@meridian.test', firstName: 'Marko', lastName: 'Novak', role: 'company_admin' },
      { email: 'dispatcher@meridian.test', firstName: 'Dina', lastName: 'Petrovic', role: 'dispatcher' },
    ],
  },
];

module.exports = {
  async up(queryInterface) {
    const passwordHash = await hash(PASSWORD);
    const now = new Date();

    const companyRows = [];
    const userRows = [];
    const membershipRows = [];

    for (const company of COMPANIES) {
      const companyId = randomUUID();

      companyRows.push({
        id: companyId,
        name: company.name,
        slug: company.slug,
        is_active: true,
        timezone: company.timezone,
        created_at: now,
        updated_at: now,
      });

      for (const user of company.users) {
        const userId = randomUUID();

        userRows.push({
          id: userId,
          email: user.email,
          password_hash: passwordHash,
          first_name: user.firstName,
          last_name: user.lastName,
          is_active: true,
          is_platform_admin: false,
          last_login_at: null,
          created_at: now,
          updated_at: now,
        });

        membershipRows.push({
          id: randomUUID(),
          company_id: companyId,
          user_id: userId,
          role: user.role,
          is_active: true,
          created_at: now,
          updated_at: now,
        });
      }
    }

    await queryInterface.bulkInsert('companies', companyRows);
    await queryInterface.bulkInsert('users', userRows);
    await queryInterface.bulkInsert('company_memberships', membershipRows);
  },

  async down(queryInterface) {
    const emails = COMPANIES.flatMap((c) => c.users.map((u) => u.email));
    const slugs = COMPANIES.map((c) => c.slug);

    await queryInterface.bulkDelete('users', { email: { [Op.in]: emails } });
    await queryInterface.bulkDelete('companies', { slug: { [Op.in]: slugs } });
  },
};
