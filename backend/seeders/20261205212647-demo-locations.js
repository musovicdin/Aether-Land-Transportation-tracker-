'use strict';

const { randomUUID } = require('node:crypto');

const { Op } = require('sequelize');

const BY_COMPANY = {
  northwind: [
    {
      name: 'Main Warehouse',
      locationType: 'warehouse',
      addressLine: 'Rajlovacka cesta 32',
      city: 'Sarajevo',
      postalCode: '71000',
      country: 'BA',
      contactName: 'Emir Begic',
      contactPhone: '+387 33 123 456',
      notes: 'Dock 3 for inbound. Gate closes 20:00.',
    },
    {
      name: 'Zenica Plant',
      locationType: 'factory',
      addressLine: 'Bulevar Kralja Tvrtka I 17',
      city: 'Zenica',
      postalCode: '72000',
      country: 'BA',
      contactName: 'Lejla Mujic',
      contactPhone: '+387 32 987 654',
      notes: null,
    },
    {
      name: 'Mostar Distribution Centre',
      locationType: 'distribution_center',
      addressLine: 'Bisce Polje bb',
      city: 'Mostar',
      postalCode: '88000',
      country: 'BA',
      contactName: null,
      contactPhone: null,
      notes: 'Forklift available on request.',
    },
    {
      name: 'Retail Park Ilidza',
      locationType: 'market',
      addressLine: 'Rustempasina 10',
      city: 'Ilidza',
      postalCode: '71210',
      country: 'BA',
      contactName: 'Store manager',
      contactPhone: '+387 33 555 010',
      notes: 'Deliveries before 09:00 only.',
    },
    {
      name: 'Tuzla Customer Depot',
      locationType: 'customer',
      addressLine: 'Rudarska 71',
      city: 'Tuzla',
      postalCode: '75000',
      country: 'BA',
      contactName: 'Nedim Karic',
      contactPhone: '+387 35 222 333',
      notes: null,
    },
    {
      name: 'Old Banja Luka Yard',
      locationType: 'other',
      addressLine: 'Veljka Mladjenovica 1',
      city: 'Banja Luka',
      postalCode: '78000',
      country: 'BA',
      contactName: null,
      contactPhone: null,
      notes: 'Closed since 2025 — kept for historical transports.',
      isActive: false,
    },
  ],
  meridian: [
    {
      name: 'Main Warehouse',
      locationType: 'warehouse',
      addressLine: 'Laxenburger Strasse 250',
      city: 'Vienna',
      postalCode: '1230',
      country: 'AT',
      contactName: 'Klara Berger',
      contactPhone: '+43 1 234 5678',
      notes: null,
    },
    {
      name: 'Graz Cross-dock',
      locationType: 'distribution_center',
      addressLine: 'Puchstrasse 88',
      city: 'Graz',
      postalCode: '8020',
      country: 'AT',
      contactName: null,
      contactPhone: null,
      notes: 'Night shift accepts inbound until 23:00.',
    },
    {
      name: 'Linz Retail Hub',
      locationType: 'market',
      addressLine: 'Industriezeile 47',
      city: 'Linz',
      postalCode: '4020',
      country: 'AT',
      contactName: 'Markus Hofer',
      contactPhone: '+43 732 445 566',
      notes: null,
    },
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
      for (const location of BY_COMPANY[company.slug] ?? []) {
        rows.push({
          id: randomUUID(),
          company_id: company.id,
          name: location.name,
          location_type: location.locationType,
          address_line: location.addressLine,
          city: location.city,
          postal_code: location.postalCode ?? null,
          country: location.country,
          contact_name: location.contactName ?? null,
          contact_phone: location.contactPhone ?? null,
          notes: location.notes ?? null,
          is_active: location.isActive !== false,
          created_at: now,
          updated_at: now,
        });
      }
    }

    if (rows.length > 0) {
      await queryInterface.bulkInsert('locations', rows);
    }
  },

  async down(queryInterface) {
    const names = Object.values(BY_COMPANY)
      .flat()
      .map((location) => location.name);

    await queryInterface.bulkDelete('locations', { name: { [Op.in]: names } });
  },
};
