'use strict';

const { randomUUID } = require('node:crypto');

const { Op } = require('sequelize');

function isoInDays(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

const BY_COMPANY = {
  northwind: [
    { firstName: 'Davor', lastName: 'Kovac', phone: '+387 61 111 222', email: 'davor.kovac@northwind.test', licenceNumber: 'BA1234567', licenceCategory: 'C, CE', expiresInDays: 540, status: 'available', notes: null },
    { firstName: 'Senad', lastName: 'Alic', phone: '+387 61 333 444', email: null, licenceNumber: 'BA2345678', licenceCategory: 'C, CE', expiresInDays: 18, status: 'available', notes: 'Licence renewal booked.' },
    { firstName: 'Mirela', lastName: 'Babic', phone: '+387 62 555 666', email: 'mirela.babic@northwind.test', licenceNumber: 'BA3456789', licenceCategory: 'B, C', expiresInDays: -12, status: 'available', notes: 'LICENCE EXPIRED — must not be dispatched.' },
    { firstName: 'Jasmin', lastName: 'Delic', phone: '+387 63 777 888', email: null, licenceNumber: 'BA4567890', licenceCategory: 'CE', expiresInDays: 25, status: 'available', notes: null },
    { firstName: 'Tarik', lastName: 'Ergic', phone: '+387 60 999 000', email: null, licenceNumber: 'BA5678901', licenceCategory: 'C', expiresInDays: 900, status: 'on_leave', notes: 'Parental leave until spring.' },
    { firstName: 'Vedran', lastName: 'Filipovic', phone: '+387 65 222 111', email: null, licenceNumber: 'BA6789012', licenceCategory: 'B', expiresInDays: 1200, status: 'inactive', notes: 'Left the company in 2025.' },
  ],
  meridian: [
    { firstName: 'Dina', lastName: 'Petrovic', phone: '+43 660 111 222', email: 'dina.petrovic@meridian.test', licenceNumber: 'AT9876543', licenceCategory: 'C, CE', expiresInDays: 700, status: 'available', notes: null },
    { firstName: 'Lukas', lastName: 'Gruber', phone: '+43 664 333 444', email: null, licenceNumber: 'AT8765432', licenceCategory: 'CE', expiresInDays: 7, status: 'available', notes: null },
    { firstName: 'Sabine', lastName: 'Huber', phone: '+43 699 555 666', email: null, licenceNumber: 'AT7654321', licenceCategory: 'C', expiresInDays: 410, status: 'available', notes: null },
  ],
};

module.exports = {
  async up(queryInterface) {
    const now = new Date();

    const [companies] = await queryInterface.sequelize.query(
      "SELECT id, slug FROM companies WHERE slug IN ('northwind', 'meridian');",
    );

    const rows = [];

    for (const company of companies) {
      for (const driver of BY_COMPANY[company.slug] ?? []) {
        rows.push({
          id: randomUUID(),
          company_id: company.id,
          first_name: driver.firstName,
          last_name: driver.lastName,
          phone: driver.phone,
          email: driver.email,
          licence_number: driver.licenceNumber,
          licence_category: driver.licenceCategory,
          licence_expires_on: isoInDays(driver.expiresInDays),
          status: driver.status,
          notes: driver.notes,
          created_at: now,
          updated_at: now,
        });
      }
    }

    if (rows.length > 0) {
      await queryInterface.bulkInsert('drivers', rows);
    }
  },

  async down(queryInterface) {
    const licences = Object.values(BY_COMPANY)
      .flat()
      .map((driver) => driver.licenceNumber);

    await queryInterface.bulkDelete('drivers', { licence_number: { [Op.in]: licences } });
  },
};
