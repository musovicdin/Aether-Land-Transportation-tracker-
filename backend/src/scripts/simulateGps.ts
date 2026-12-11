import { Op } from 'sequelize';

import { assertDatabaseConnection, initModels, sequelize } from '../db/index.js';
import { Location } from '../models/location.js';
import { Transport } from '../models/transport.js';
import { TransportEvent } from '../models/transportEvent.js';
import { TransportStop } from '../models/transportStop.js';
import { ACTIVE_STATUSES } from '../services/transportLifecycle.js';
import { recordPosition } from '../services/transportEventService.js';

const INTERVAL_MS = 5_000;

const STEPS_PER_LEG = 24;

const CITIES: Record<string, [number, number]> = {
  'Banja Luka': [44.7722, 17.191],
  Sarajevo: [43.8563, 18.4131],
  Ilidza: [43.8306, 18.31],
  Mostar: [43.3438, 17.8078],
  Tuzla: [44.5382, 18.6761],
  Zenica: [44.2039, 17.9066],
  Graz: [47.0707, 15.4395],
  Linz: [48.3069, 14.2858],
  Vienna: [48.2082, 16.3738],
};

type Point = [number, number];

type Route = {
  transportId: string;
  companyId: string;
  reference: string;
  points: Point[];
  places: string[];
};

function pointOf(location: Location | null | undefined): Point | null {
  if (!location) return null;

  if (location.latitude && location.longitude) {
    return [Number(location.latitude), Number(location.longitude)];
  }

  return CITIES[location.city] ?? null;
}

async function routes(): Promise<Route[]> {
  const transports = await Transport.findAll({
    where: { status: { [Op.in]: [...ACTIVE_STATUSES] } },
    include: [
      {
        model: TransportStop,
        as: 'stops',
        include: [{ model: Location, as: 'location' }],
      },
    ],
    order: [['reference', 'ASC']],
  });

  const found: Route[] = [];

  for (const transport of transports) {
    const stops = [...(transport.stops ?? [])].sort((a, b) => a.sequence - b.sequence);

    const points: Point[] = [];
    const places: string[] = [];

    for (const stop of stops) {
      const point = pointOf(stop.location);
      if (!point) continue;

      points.push(point);
      places.push(stop.location?.city ?? 'unknown');
    }

    if (points.length < 2) {
      console.log(
        `  skipping ${transport.reference}: needs two stops with coordinates, has ${points.length}`,
      );
      continue;
    }

    found.push({
      transportId: transport.id,
      companyId: transport.companyId,
      reference: transport.reference,
      points,
      places,
    });
  }

  return found;
}

async function fixesSoFar(route: Route): Promise<number> {
  return TransportEvent.count({
    where: {
      companyId: route.companyId,
      transportId: route.transportId,
      eventType: 'position_reported',
    },
  });
}

const fixed = (value: number): string => value.toFixed(6);

function pointAt(route: Route, step: number): { latitude: string; longitude: string } {
  const legs = route.points.length - 1;
  const clamped = Math.min(step, legs * STEPS_PER_LEG);

  const leg = Math.min(Math.floor(clamped / STEPS_PER_LEG), legs - 1);
  const within = (clamped - leg * STEPS_PER_LEG) / STEPS_PER_LEG;

  const [fromLat, fromLng] = route.points[leg] as Point;
  const [toLat, toLng] = route.points[leg + 1] as Point;
  const wander = () => (Math.random() - 0.5) * 0.002;

  return {
    latitude: fixed(fromLat + (toLat - fromLat) * within + wander()),
    longitude: fixed(fromLng + (toLng - fromLng) * within + wander()),
  };
}

async function tick(): Promise<void> {
  const active = await routes();

  if (active.length === 0) {
    console.log('  no transports under way — dispatch one, or set a transport to in_transit');

    return;
  }

  for (const route of active) {
    const legs = route.points.length - 1;
    const total = legs * STEPS_PER_LEG;
    const reported = await fixesSoFar(route);

    if (reported >= total) {
      console.log(`  ${route.reference}  reached ${route.places.at(-1)} — no further fixes`);
      continue;
    }

    const step = reported + 1;
    const { latitude, longitude } = pointAt(route, step);

    await recordPosition(route.companyId, route.transportId, {
      latitude,
      longitude,
      source: 'gps',
      userId: null,
    });

    const percent = Math.round((step / total) * 100);
    console.log(
      `  ${route.reference.padEnd(13)} ${String(percent).padStart(3)}%  ` +
        `${latitude}, ${longitude}   ${route.places.join(' -> ')}`,
    );
  }
}

initModels();
await assertDatabaseConnection();

console.log(`\nGPS simulation — a fix every ${INTERVAL_MS / 1000}s, ${STEPS_PER_LEG} steps per leg.`);
console.log('Straight lines between stops, not roads. Nothing here is a real location.\n');

await tick();
const timer = setInterval(() => {
  void tick().catch((error) => console.error('  tick failed:', (error as Error).message));
}, INTERVAL_MS);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    clearInterval(timer);
    console.log('\nsimulation stopped');
    void sequelize.close().then(() => process.exit(0));
  });
}
