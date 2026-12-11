'use strict';

const { randomUUID } = require('node:crypto');

const { Op, QueryTypes } = require('sequelize');

const MARKER = 'SEED';

const PLAN = [
  { status: 'draft', dayOffset: 6, resourced: false, stops: 2, served: 0, description: 'Tuzla spare-parts collection' },
  { status: 'planned', dayOffset: 2, resourced: true, stops: 3, served: 0, description: 'Sarajevo → Mostar beverages' },
  {
    status: 'in_transit',
    dayOffset: 0,
    resourced: true,
    departed: true,
    delayed: 'Border queue at Bosanski Samac',
    stops: 3,
    served: 1,
    description: 'Zenica → Banja Luka steel coils',
  },
  {
    status: 'unloading',
    dayOffset: -1,
    resourced: true,
    departed: true,
    stops: 2,
    served: 1,
    description: 'Bihac retail replenishment',
  },
  {
    status: 'completed',
    dayOffset: -4,
    resourced: true,
    departed: true,
    arrived: true,
    stops: 2,
    served: 2,
    description: 'Mostar → Sarajevo return load',
  },
  {
    status: 'cancelled',
    dayOffset: 3,
    resourced: false,
    cancellationReason: 'Customer postponed the order',
    stops: 2,
    served: 0,
    description: 'Gorazde delivery (postponed)',
  },
];

const PER_COMPANY = { northwind: 6, meridian: 2 };

function at(dayOffset, hour) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + dayOffset);
  date.setUTCHours(hour, 0, 0, 0);
  return date;
}

module.exports = {
  async up(queryInterface) {
    const sequelize = queryInterface.sequelize;
    const now = new Date();
    const year = now.getUTCFullYear();
    const prefix = `TR-${year}-`;

    const companies = await sequelize.query(
      'SELECT id, slug FROM companies WHERE slug IN (:slugs)',
      { type: QueryTypes.SELECT, replacements: { slugs: Object.keys(PER_COMPANY) } },
    );

    const transportRows = [];
    const stopRows = [];
    const eventRows = [];
    const vehicleUpdates = [];
    const driverUpdates = [];

    for (const company of companies) {
      const [actor] = await sequelize.query(
        `SELECT u.id FROM users u
           JOIN company_memberships m ON m.user_id = u.id
          WHERE m.company_id = :companyId AND m.is_active = true
          ORDER BY (m.role = 'dispatcher') DESC, u.created_at ASC
          LIMIT 1`,
        { type: QueryTypes.SELECT, replacements: { companyId: company.id } },
      );

      const [highest] = await sequelize.query(
        `SELECT reference FROM transports
          WHERE company_id = :companyId AND reference LIKE :prefix
          ORDER BY reference DESC LIMIT 1`,
        {
          type: QueryTypes.SELECT,
          replacements: { companyId: company.id, prefix: `${prefix}%` },
        },
      );

      let sequence = 0;
      if (highest) {
        const tail = highest.reference.slice(prefix.length);
        if (/^\d+$/.test(tail)) sequence = Number(tail);
      }

      const vehicles = await sequelize.query(
        `SELECT id FROM vehicles
          WHERE company_id = :companyId AND status = 'available'
          ORDER BY plate`,
        { type: QueryTypes.SELECT, replacements: { companyId: company.id } },
      );

      const drivers = await sequelize.query(
        `SELECT id FROM drivers
          WHERE company_id = :companyId AND status = 'available'
            AND licence_expires_on > CURRENT_DATE
          ORDER BY last_name`,
        { type: QueryTypes.SELECT, replacements: { companyId: company.id } },
      );

      const locations = await sequelize.query(
        `SELECT id, name FROM locations
          WHERE company_id = :companyId AND is_active = true
          ORDER BY name`,
        { type: QueryTypes.SELECT, replacements: { companyId: company.id } },
      );

      let resourceIndex = 0;

      for (const plan of PLAN.slice(0, PER_COMPANY[company.slug])) {
        const terminal = plan.status === 'completed' || plan.status === 'cancelled';
        const slot = terminal ? 0 : resourceIndex;

        const vehicle = plan.resourced ? vehicles[slot] : undefined;
        const driver = plan.resourced ? drivers[slot] : undefined;
        if (plan.resourced && !terminal) resourceIndex += 1;

        if (plan.resourced && (!vehicle || !driver)) continue;

        sequence += 1;
        const id = randomUUID();
        const reference = `${prefix}${String(sequence).padStart(4, '0')}`;
        const departure = at(plan.dayOffset, 7);
        const arrival = at(plan.dayOffset, 17);

        transportRows.push({
          id,
          company_id: company.id,
          reference,
          external_reference: `${MARKER}-${company.slug}-${sequence}`,
          description: plan.description,
          priority: plan.status === 'in_transit' ? 'high' : 'normal',
          status: plan.status,
          vehicle_id: vehicle ? vehicle.id : null,
          driver_id: driver ? driver.id : null,
          planned_departure_at: departure,
          planned_arrival_at: arrival,
          actual_departure_at: plan.departed ? departure : null,
          actual_arrival_at: plan.arrived ? arrival : null,
          cargo_description: 'Palletised general cargo',
          cargo_weight_kg: '11400.00',
          cargo_quantity: '16.000',
          cargo_unit: 'pallets',
          cargo_handling: null,
          notes: null,
          is_delayed: Boolean(plan.delayed),
          delay_reason: plan.delayed ?? null,
          has_exception: false,
          exception_reason: null,
          cancellation_reason: plan.cancellationReason ?? null,
          created_by_user_id: actor ? actor.id : null,
          created_at: now,
          updated_at: now,
        });

        const stopEvents = [];

        const event = (eventType, occurredAt, metadata, stopId = null, locationId = null) => {
          eventRows.push({
            id: randomUUID(),
            company_id: company.id,
            transport_id: id,
            transport_stop_id: stopId,
            event_type: eventType,
            source: 'manual',
            user_id: actor ? actor.id : null,
            location_id: locationId,
            latitude: null,
            longitude: null,
            metadata: JSON.stringify(metadata ?? {}),
            occurred_at: occurredAt,
            created_at: now,
            updated_at: now,
          });
        };

        const stopCount = Math.min(plan.stops ?? 0, locations.length);

        for (let position = 1; position <= stopCount; position += 1) {
          const location = locations[(sequence + position) % locations.length];
          const served = position <= (plan.served ?? 0);
          const stopId = randomUUID();

          const stopType =
            position === 1 ? 'pickup' : position === stopCount ? 'delivery' : 'both';

          const plannedAt = at(plan.dayOffset, 7 + position * 2);

          stopRows.push({
            id: stopId,
            company_id: company.id,
            transport_id: id,
            location_id: location.id,
            sequence: position,
            stop_type: stopType,
            status: served ? 'completed' : 'pending',
            planned_arrival_at: plannedAt,
            planned_departure_at: null,
            actual_arrival_at: served ? plannedAt : null,
            actual_departure_at: served ? plannedAt : null,
            notes: null,
            created_at: now,
            updated_at: now,
          });

          stopEvents.push({ stopId, eventType: 'stop_added', occurredAt: now, locationId: location.id,
            metadata: { sequence: position, locationName: location.name, stopType } });

          if (served) {
            for (const eventType of ['stop_arrived', 'stop_completed']) {
              stopEvents.push({ stopId, eventType, occurredAt: plannedAt, locationId: location.id,
                metadata: { sequence: position, locationName: location.name } });
            }
          }
        }

        event('created', now, { reference, status: 'draft' });
        if (plan.status !== 'draft') {
          const statusEvent = plan.status === 'cancelled' ? 'cancelled' : 'status_changed';
          event(statusEvent, now, { fromStatus: 'draft', toStatus: plan.status });
        }
        if (plan.departed) event('departed', departure, {});
        if (plan.delayed) event('delay_reported', departure, { reason: plan.delayed });
        if (plan.arrived) event('arrived', arrival, {});

        for (const stopEvent of stopEvents) {
          event(
            stopEvent.eventType,
            stopEvent.occurredAt,
            stopEvent.metadata,
            stopEvent.stopId,
            stopEvent.locationId,
          );
        }

        const holds = plan.status !== 'completed' && plan.status !== 'cancelled';
        if (holds && vehicle) vehicleUpdates.push(vehicle.id);
        if (holds && driver) driverUpdates.push(driver.id);
      }
    }

    await queryInterface.bulkInsert('transports', transportRows);
    await queryInterface.bulkInsert('transport_stops', stopRows);
    await queryInterface.bulkInsert('transport_events', eventRows);

    if (vehicleUpdates.length > 0) {
      await queryInterface.bulkUpdate(
        'vehicles',
        { status: 'assigned' },
        { id: { [Op.in]: vehicleUpdates } },
      );
    }

    if (driverUpdates.length > 0) {
      await queryInterface.bulkUpdate(
        'drivers',
        { status: 'assigned' },
        { id: { [Op.in]: driverUpdates } },
      );
    }
  },

  async down(queryInterface) {
    const sequelize = queryInterface.sequelize;

    await sequelize.query(
      `UPDATE vehicles SET status = 'available' WHERE status = 'assigned' AND id IN (
         SELECT vehicle_id FROM transports
          WHERE vehicle_id IS NOT NULL AND external_reference LIKE :marker)`,
      { replacements: { marker: `${MARKER}-%` } },
    );

    await sequelize.query(
      `UPDATE drivers SET status = 'available' WHERE status = 'assigned' AND id IN (
         SELECT driver_id FROM transports
          WHERE driver_id IS NOT NULL AND external_reference LIKE :marker)`,
      { replacements: { marker: `${MARKER}-%` } },
    );

    await queryInterface.bulkDelete('transports', {
      external_reference: { [Op.like]: `${MARKER}-%` },
    });
  },
};
