'use strict';

const { randomUUID } = require('node:crypto');

const { Op } = require('sequelize');

const BY_COMPANY = {
  northwind: [
    { plate: 'A01-A-001', vehicleType: 'truck', brand: 'Volvo', model: 'FH16', capacityWeightKg: '24000.00', capacityVolumeM3: '90.000', status: 'available', notes: null },
    { plate: 'A12-K-455', vehicleType: 'truck', brand: 'Mercedes-Benz', model: 'Actros', capacityWeightKg: '22000.00', capacityVolumeM3: '86.500', status: 'available', notes: 'Long-haul, Sarajevo–Vienna rotation.' },
    { plate: 'J45-T-990', vehicleType: 'tractor_unit', brand: 'Scania', model: 'R450', capacityWeightKg: '26000.00', capacityVolumeM3: null, status: 'available', notes: null },
    { plate: 'K77-E-212', vehicleType: 'van', brand: 'Ford', model: 'Transit', capacityWeightKg: '1400.00', capacityVolumeM3: '11.000', status: 'maintenance', notes: 'Brake service booked for Friday.' },
    { plate: 'M09-O-834', vehicleType: 'van', brand: 'Renault', model: 'Master', capacityWeightKg: '1600.00', capacityVolumeM3: '13.000', status: 'available', notes: null },
    { plate: 'T31-J-118', vehicleType: 'car', brand: 'Skoda', model: 'Octavia', capacityWeightKg: null, capacityVolumeM3: null, status: 'available', notes: 'Site visits.' },
    { plate: 'B88-Z-004', vehicleType: 'truck', brand: 'MAN', model: 'TGX', capacityWeightKg: '23000.00', capacityVolumeM3: '88.000', status: 'inactive', notes: 'Sold in 2025 — kept for transport history.' },
  ],
  meridian: [
    { plate: 'A01-A-001', vehicleType: 'truck', brand: 'DAF', model: 'XF', capacityWeightKg: '25000.00', capacityVolumeM3: '92.000', status: 'available', notes: 'Same plate as a Northwind vehicle — plates are unique per company.' },
    { plate: 'W-21456X', vehicleType: 'truck', brand: 'Iveco', model: 'S-Way', capacityWeightKg: '24000.00', capacityVolumeM3: '90.000', status: 'available', notes: null },
    { plate: 'G-88102B', vehicleType: 'van', brand: 'Volkswagen', model: 'Crafter', capacityWeightKg: '1500.00', capacityVolumeM3: '14.000', status: 'available', notes: null },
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
      for (const vehicle of BY_COMPANY[company.slug] ?? []) {
        rows.push({
          id: randomUUID(),
          company_id: company.id,
          plate: vehicle.plate,
          vehicle_type: vehicle.vehicleType,
          brand: vehicle.brand,
          model: vehicle.model,
          capacity_weight_kg: vehicle.capacityWeightKg,
          capacity_volume_m3: vehicle.capacityVolumeM3,
          status: vehicle.status,
          notes: vehicle.notes,
          created_at: now,
          updated_at: now,
        });
      }
    }

    if (rows.length > 0) {
      await queryInterface.bulkInsert('vehicles', rows);
    }
  },

  async down(queryInterface) {
    const plates = Object.values(BY_COMPANY)
      .flat()
      .map((vehicle) => vehicle.plate);

    await queryInterface.bulkDelete('vehicles', { plate: { [Op.in]: plates } });
  },
};
