import { Op } from 'sequelize';

import { Driver } from '../models/driver.js';
import { Location } from '../models/location.js';
import { Transport, type TransportStatus } from '../models/transport.js';
import { TransportStop, type StopStatus, type StopType } from '../models/transportStop.js';
import { Vehicle } from '../models/vehicle.js';
import { ACTIVE_STATUSES } from './transportLifecycle.js';
import { latestPositionsFor, type PositionView } from './transportEventService.js';

export type FleetStopView = {
  id: string;
  sequence: number;
  stopType: StopType;
  status: StopStatus;
  location: {
    id: string;
    name: string;
    city: string;
    latitude: string;
    longitude: string;
  };
};

export type FleetTransportView = {
  id: string;
  reference: string;
  status: TransportStatus;
  isDelayed: boolean;
  hasException: boolean;
  vehicle: { id: string; plate: string } | null;
  driver: { id: string; firstName: string; lastName: string } | null;
  position: PositionView | null;
  stops: FleetStopView[];
  plannedArrivalAt: string | null;
};

export type FleetView = {
  transports: FleetTransportView[];
  unlocated: number;
  generatedAt: string;
};

function placeOf(location: Location | null | undefined): FleetStopView['location'] | null {
  if (!location?.latitude || !location.longitude) return null;

  return {
    id: location.id,
    name: location.name,
    city: location.city,
    latitude: location.latitude,
    longitude: location.longitude,
  };
}

async function plottableStops(
  companyId: string,
  transportIds: string[],
): Promise<Map<string, FleetStopView[]>> {
  const byTransport = new Map<string, FleetStopView[]>();
  if (transportIds.length === 0) return byTransport;

  const stops = await TransportStop.findAll({
    where: { companyId, transportId: { [Op.in]: transportIds } },
    include: [{ model: Location, as: 'location' }],
    order: [['sequence', 'ASC']],
  });

  for (const stop of stops) {
    const location = placeOf(stop.location);
    if (!location) continue;

    const bucket = byTransport.get(stop.transportId) ?? [];
    bucket.push({
      id: stop.id,
      sequence: stop.sequence,
      stopType: stop.stopType,
      status: stop.status,
      location,
    });
    byTransport.set(stop.transportId, bucket);
  }

  return byTransport;
}

export async function getFleet(companyId: string): Promise<FleetView> {
  const transports = await Transport.findAll({
    where: { companyId, status: { [Op.in]: [...ACTIVE_STATUSES] } },
    include: [
      { model: Vehicle, as: 'vehicle' },
      { model: Driver, as: 'driver' },
    ],
    order: [['reference', 'ASC']],
  });

  const ids = transports.map((transport) => transport.id);

  const positions = await latestPositionsFor(companyId, ids);
  const stops = await plottableStops(companyId, ids);

  const views: FleetTransportView[] = transports.map((transport) => ({
    id: transport.id,
    reference: transport.reference,
    status: transport.status,
    isDelayed: transport.isDelayed,
    hasException: transport.hasException,
    vehicle: transport.vehicle
      ? { id: transport.vehicle.id, plate: transport.vehicle.plate }
      : null,
    driver: transport.driver
      ? {
          id: transport.driver.id,
          firstName: transport.driver.firstName,
          lastName: transport.driver.lastName,
        }
      : null,
    position: positions.get(transport.id) ?? null,
    stops: stops.get(transport.id) ?? [],
    plannedArrivalAt: transport.plannedArrivalAt?.toISOString() ?? null,
  }));

  return {
    transports: views,
    unlocated: views.filter((view) => view.position === null).length,
    generatedAt: new Date().toISOString(),
  };
}
