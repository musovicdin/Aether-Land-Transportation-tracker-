'use strict';

const { randomUUID } = require('node:crypto');

const { QueryTypes } = require('sequelize');

const KINDS_BY_STOP_TYPE = {
  pickup: ['loading'],
  delivery: ['unloading'],
  both: ['loading', 'unloading'],
};

const TABLES = { loading: 'loading_records', unloading: 'unloading_records' };
const EVENTS = {
  loading: { started: 'loading_started', completed: 'loading_completed' },
  unloading: { started: 'unloading_started', completed: 'unloading_completed' },
};

const MINUTES = { loading: 45, unloading: 75 };

function plus(date, minutes) {
  return new Date(date.getTime() + minutes * 60_000);
}

function oneUnitShort(quantity) {
  if (!quantity) return null;
  const short = Number(quantity) - 1;
  return short > 0 ? short.toFixed(3) : null;
}

function weightFor(weightKg, quantity, shortQuantity) {
  if (!weightKg || !quantity || !shortQuantity) return weightKg;
  return ((Number(weightKg) * Number(shortQuantity)) / Number(quantity)).toFixed(2);
}

module.exports = {
  async up(queryInterface) {
    const sequelize = queryInterface.sequelize;
    const now = new Date();

    const transports = await sequelize.query(
      `SELECT id, company_id, status, cargo_weight_kg, cargo_quantity, cargo_unit,
              planned_departure_at
         FROM transports
        WHERE external_reference LIKE 'SEED-%'
        ORDER BY reference`,
      { type: QueryTypes.SELECT },
    );

    const loadingRows = [];
    const unloadingRows = [];
    const eventRows = [];

    for (const transport of transports) {
      const [actor] = await sequelize.query(
        `SELECT u.id FROM users u
           JOIN company_memberships m ON m.user_id = u.id
          WHERE m.company_id = :companyId AND m.is_active = true
          ORDER BY (m.role = 'dispatcher') DESC, u.created_at ASC
          LIMIT 1`,
        { type: QueryTypes.SELECT, replacements: { companyId: transport.company_id } },
      );

      if (!actor) continue;

      const stops = await sequelize.query(
        `SELECT s.id, s.sequence, s.stop_type, s.status, s.actual_arrival_at,
                s.planned_arrival_at, s.location_id, l.name AS location_name
           FROM transport_stops s
           JOIN locations l ON l.id = s.location_id
          WHERE s.transport_id = :transportId
          ORDER BY s.sequence`,
        { type: QueryTypes.SELECT, replacements: { transportId: transport.id } },
      );

      const served = stops.filter((stop) => stop.status === 'completed');
      const lastServed = served.length > 0 ? served[served.length - 1] : null;

      for (const stop of served) {
        for (const kind of KINDS_BY_STOP_TYPE[stop.stop_type] ?? []) {
          const startedAt = stop.actual_arrival_at ?? stop.planned_arrival_at ?? transport.planned_departure_at ?? now;
          const completedAt = plus(new Date(startedAt), MINUTES[kind]);

          const shorted =
            kind === 'unloading' &&
            transport.status === 'completed' &&
            lastServed &&
            stop.id === lastServed.id;

          const shortQuantity = shorted ? oneUnitShort(transport.cargo_quantity) : null;
          const quantity = shortQuantity ?? transport.cargo_quantity;
          const weightKg = shortQuantity
            ? weightFor(transport.cargo_weight_kg, transport.cargo_quantity, shortQuantity)
            : transport.cargo_weight_kg;

          const record = {
            id: randomUUID(),
            company_id: transport.company_id,
            transport_id: transport.id,
            transport_stop_id: stop.id,
            started_at: startedAt,
            completed_at: completedAt,
            responsible_user_id: actor.id,
            weight_kg: weightKg,
            quantity,
            quantity_unit: transport.cargo_unit,
            confirmed: true,
            notes: kind === 'loading' ? 'Sealed and checked against the manifest' : null,
            created_at: now,
            updated_at: now,
          };

          if (kind === 'loading') {
            loadingRows.push(record);
          } else {
            unloadingRows.push({
              ...record,
              discrepancy_type: shortQuantity ? 'missing' : null,
              discrepancy_notes: shortQuantity
                ? 'One pallet short on arrival, noted on the delivery sheet and signed by the consignee'
                : null,
            });
          }

          const shared = {
            kind,
            sequence: stop.sequence,
            locationName: stop.location_name,
          };

          const event = (eventType, occurredAt, metadata) => {
            eventRows.push({
              id: randomUUID(),
              company_id: transport.company_id,
              transport_id: transport.id,
              transport_stop_id: stop.id,
              event_type: eventType,
              source: 'manual',
              user_id: actor.id,
              location_id: stop.location_id,
              latitude: null,
              longitude: null,
              metadata: JSON.stringify(metadata),
              occurred_at: occurredAt,
              created_at: now,
              updated_at: now,
            });
          };

          event(EVENTS[kind].started, startedAt, shared);
          event(EVENTS[kind].completed, completedAt, {
            ...shared,
            durationMinutes: MINUTES[kind],
            confirmed: true,
            weightKg,
            quantity,
            quantityUnit: transport.cargo_unit,
            discrepancyType: shortQuantity ? 'missing' : null,
          });
        }
      }
    }

    if (loadingRows.length > 0) await queryInterface.bulkInsert('loading_records', loadingRows);
    if (unloadingRows.length > 0) {
      await queryInterface.bulkInsert('unloading_records', unloadingRows);
    }
    if (eventRows.length > 0) await queryInterface.bulkInsert('transport_events', eventRows);
  },

  async down(queryInterface) {
    const sequelize = queryInterface.sequelize;

    const seeded = `SELECT id FROM transports WHERE external_reference LIKE 'SEED-%'`;

    for (const table of Object.values(TABLES)) {
      await sequelize.query(`DELETE FROM ${table} WHERE transport_id IN (${seeded})`);
    }

    await sequelize.query(
      `DELETE FROM transport_events
        WHERE transport_id IN (${seeded})
          AND event_type IN ('loading_started', 'loading_completed',
                             'unloading_started', 'unloading_completed')`,
    );
  },
};
