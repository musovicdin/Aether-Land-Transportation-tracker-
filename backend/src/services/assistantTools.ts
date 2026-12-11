import { type FunctionDeclaration, Type } from '@google/genai';

import { LICENCE_STATUSES } from '../lib/licence.js';
import { DRIVER_STATUSES } from '../models/driver.js';
import { TRANSPORT_PRIORITIES, TRANSPORT_STATUSES } from '../models/transport.js';
import { VEHICLE_STATUSES, VEHICLE_TYPES } from '../models/vehicle.js';
import { REPORT_KEYS } from '../schemas/report.js';
import * as dashboardService from './dashboardService.js';
import * as driverService from './driverService.js';
import * as reportService from './reportService.js';
import * as trackingService from './trackingService.js';
import * as transportService from './transportService.js';
import * as vehicleService from './vehicleService.js';

const MAX_ROWS = 25;

type ToolHandler = (args: Record<string, unknown>) => Promise<unknown>;

export type AssistantTool = {
  declaration: FunctionDeclaration;
  handler: ToolHandler;
};

function str(args: Record<string, unknown>, key: string): string | undefined {
  const value = args[key];
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

function bool(args: Record<string, unknown>, key: string): boolean | undefined {
  const value = args[key];
  return typeof value === 'boolean' ? value : undefined;
}

function oneOf<T extends string>(
  args: Record<string, unknown>,
  key: string,
  allowed: readonly T[],
): T | undefined {
  const value = args[key];
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : undefined;
}

function manyOf<T extends string>(
  args: Record<string, unknown>,
  key: string,
  allowed: readonly T[],
): T[] | undefined {
  const value = args[key];
  if (!Array.isArray(value)) return undefined;

  const kept = value.filter(
    (entry): entry is T => typeof entry === 'string' && (allowed as readonly string[]).includes(entry),
  );

  return kept.length > 0 ? kept : undefined;
}

function instant(args: Record<string, unknown>, key: string): Date | undefined {
  const value = str(args, key);
  if (!value) return undefined;

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export function buildTools(companyId: string): Map<string, AssistantTool> {
  const tools: AssistantTool[] = [
    {
      declaration: {
        name: 'list_drivers',
        description:
          'List the drivers in the company, with their availability and licence status. ' +
          'Use this for questions about who is available, who is on leave, and which ' +
          'driving licences have expired or expire soon. Does not say where a driver is — ' +
          'use get_fleet_positions for that.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            search: {
              type: Type.STRING,
              description: "Match part of a driver's first or last name.",
            },
            status: {
              type: Type.STRING,
              enum: [...DRIVER_STATUSES],
              description: 'Availability. "assigned" means currently held by a transport.',
            },
            licence: {
              type: Type.STRING,
              enum: [...LICENCE_STATUSES],
              description:
                '"expired" is already past; "expiring_soon" is within the next 30 days.',
            },
          },
        },
      },
      handler: async (args) => {
        const { data, meta } = await driverService.listDrivers(companyId, {
          page: 1,
          pageSize: MAX_ROWS,
          search: str(args, 'search'),
          status: oneOf(args, 'status', DRIVER_STATUSES),
          licence: oneOf(args, 'licence', LICENCE_STATUSES),
          sort: 'lastName',
          direction: 'asc',
        });

        return {
          totalMatching: meta.total,
          drivers: data.map((driver) => ({
            name: `${driver.firstName} ${driver.lastName}`,
            status: driver.status,
            licenceStatus: driver.licenceStatus,
            licenceExpiresOn: driver.licenceExpiresOn,
          })),
        };
      },
    },

    {
      declaration: {
        name: 'list_vehicles',
        description:
          'List the vehicles in the fleet with their type and status. Use this for ' +
          'questions about which trucks are available, in maintenance, or already assigned.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            search: { type: Type.STRING, description: 'Match part of a licence plate.' },
            status: {
              type: Type.STRING,
              enum: [...VEHICLE_STATUSES],
              description: '"assigned" means currently held by a transport.',
            },
            vehicleType: { type: Type.STRING, enum: [...VEHICLE_TYPES] },
          },
        },
      },
      handler: async (args) => {
        const { data, meta } = await vehicleService.listVehicles(companyId, {
          page: 1,
          pageSize: MAX_ROWS,
          search: str(args, 'search'),
          status: oneOf(args, 'status', VEHICLE_STATUSES),
          vehicleType: oneOf(args, 'vehicleType', VEHICLE_TYPES),
          sort: 'plate',
          direction: 'asc',
        });

        return {
          totalMatching: meta.total,
          vehicles: data.map((vehicle) => ({
            plate: vehicle.plate,
            vehicleType: vehicle.vehicleType,
            status: vehicle.status,
            capacityWeightKg: vehicle.capacityWeightKg,
          })),
        };
      },
    },

    {
      declaration: {
        name: 'list_transports',
        description:
          'List transports (journeys) with their status, route and assigned vehicle and ' +
          'driver. Use this to answer whether a specific transport is under way, what is ' +
          'delayed, what has an exception open, and what a given driver or truck is doing. ' +
          'Search by transport reference such as TR-2026-0003.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            search: {
              type: Type.STRING,
              description: 'Match a transport reference, external reference or description.',
            },
            status: {
              type: Type.ARRAY,
              items: { type: Type.STRING, enum: [...TRANSPORT_STATUSES] },
              description:
                'One or more lifecycle statuses. "in_transit" is driving between stops; ' +
                'a transport under way is one of loading, dispatched, in_transit, arrived, unloading.',
            },
            priority: { type: Type.STRING, enum: [...TRANSPORT_PRIORITIES] },
            delayed: {
              type: Type.BOOLEAN,
              description:
                'Delay is a FLAG, not a status — a transport can be in_transit AND delayed. ' +
                'The flag PERSISTS after a transport completes, so this filter alone also ' +
                'returns finished journeys that were once delayed. For "what is delayed right ' +
                'now", combine it with the statuses still under way.',
            },
            exception: { type: Type.BOOLEAN, description: 'Whether an exception is open.' },
          },
        },
      },
      handler: async (args) => {
        const { data, meta } = await transportService.listTransports(companyId, {
          page: 1,
          pageSize: MAX_ROWS,
          search: str(args, 'search'),
          status: manyOf(args, 'status', TRANSPORT_STATUSES),
          priority: oneOf(args, 'priority', TRANSPORT_PRIORITIES),
          delayed: bool(args, 'delayed'),
          exception: bool(args, 'exception'),
          sort: 'plannedDepartureAt',
          direction: 'desc',
        });

        return {
          totalMatching: meta.total,
          transports: data.map((transport) => ({
            reference: transport.reference,
            status: transport.status,
            priority: transport.priority,
            isDelayed: transport.isDelayed,
            delayReason: transport.delayReason,
            hasException: transport.hasException,
            exceptionReason: transport.exceptionReason,
            vehiclePlate: transport.vehicle?.plate ?? null,
            driverName: transport.driver
              ? `${transport.driver.firstName} ${transport.driver.lastName}`
              : null,
            origin: transport.route.origin?.name ?? null,
            destination: transport.route.destination?.name ?? null,
            completedStops: transport.route.completedStops,
            stopCount: transport.route.stopCount,
            plannedDepartureAt: transport.plannedDepartureAt,
            plannedArrivalAt: transport.plannedArrivalAt,
            actualDepartureAt: transport.actualDepartureAt,
          })),
        };
      },
    },

    {
      declaration: {
        name: 'get_fleet_positions',
        description:
          'Where every transport currently on the road last reported being, with its ' +
          'driver, plate and next stop. This is the tool for "where is driver X" and ' +
          '"where is truck Y right now". Takes no arguments: it returns the whole active ' +
          'fleet and you pick the one asked about.',
        parameters: { type: Type.OBJECT, properties: {} },
      },
      handler: async () => {
        const fleet = await trackingService.getFleet(companyId);

        return {
          generatedAt: fleet.generatedAt,
          withoutReportedPosition: fleet.unlocated,
          transports: fleet.transports.map((transport) => ({
            reference: transport.reference,
            status: transport.status,
            isDelayed: transport.isDelayed,
            hasException: transport.hasException,
            vehiclePlate: transport.vehicle?.plate ?? null,
            driverName: transport.driver
              ? `${transport.driver.firstName} ${transport.driver.lastName}`
              : null,
            lastPosition: transport.position
              ? {
                  latitude: transport.position.latitude,
                  longitude: transport.position.longitude,
                  reportedAt: transport.position.occurredAt,
                  source: transport.position.source,
                }
              : null,
            nextStop:
              transport.stops.find((stop) => stop.status !== 'completed')?.location?.name ?? null,
            plannedArrivalAt: transport.plannedArrivalAt,
          })),
        };
      },
    },

    {
      declaration: {
        name: 'get_dashboard_summary',
        description:
          'The headline operational numbers for the company right now: active, upcoming, ' +
          'completed and delayed transport counts, fleet and driver availability, and the ' +
          'status distribution. Use this for "how are we doing today" and any question ' +
          'about totals. "Completed today" is counted in the company\'s own time zone.',
        parameters: { type: Type.OBJECT, properties: {} },
      },
      handler: async () => {
        const dashboard = await dashboardService.getDashboard(companyId);

        return {
          metrics: dashboard.metrics,
          vehiclesByStatus: dashboard.fleet.vehicles,
          driversByStatus: dashboard.fleet.drivers,
          statusDistribution: dashboard.statusDistribution,
          timeZone: dashboard.timeZone,
        };
      },
    },

    {
      declaration: {
        name: 'run_report',
        description:
          'Run one of the seven standard reports over an optional date range. Use this ' +
          'when the question asks for history, totals over a period, utilisation, or ' +
          'durations rather than the current state. Each report states which date column ' +
          'its range applies to.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            report: {
              type: Type.STRING,
              enum: [...REPORT_KEYS],
              description: 'Which report to run.',
            },
            from: {
              type: Type.STRING,
              description: 'Start of the range, an ISO-8601 instant with an offset, e.g. 2026-12-01T00:00:00Z.',
            },
            to: { type: Type.STRING, description: 'End of the range, an ISO-8601 instant with an offset.' },
          },
          required: ['report'],
        },
      },
      handler: async (args) => {
        const report = oneOf(args, 'report', REPORT_KEYS);
        if (!report) {
          return { error: `Unknown report. The available reports are: ${REPORT_KEYS.join(', ')}.` };
        }

        const result = await reportService.runReport(companyId, report, {
          from: instant(args, 'from'),
          to: instant(args, 'to'),
        });

        return {
          report: result.report,
          title: result.title,
          dateField: result.dateField,
          summary: result.summary,
          columns: result.columns.map((column) => column.key),
          rows: result.rows.slice(0, MAX_ROWS),
          rowCount: result.rowCount,
          truncated: result.truncated || result.rowCount > MAX_ROWS,
        };
      },
    },
  ];

  return new Map(tools.map((tool) => [tool.declaration.name!, tool]));
}

export function declarationsOf(tools: Map<string, AssistantTool>): FunctionDeclaration[] {
  return [...tools.values()].map((tool) => tool.declaration);
}
