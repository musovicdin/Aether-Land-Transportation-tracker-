import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { LatLngBounds, type Map as LeafletMap } from 'leaflet'
import { MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip } from 'react-leaflet'
import { Crosshair, MapPinned, Radar, Satellite, TriangleAlert, User as UserIcon } from 'lucide-react'

import { Badge } from '../Badge'
import { Button } from '../Button'
import { Card, CardHeader } from '../Card'
import { EmptyState } from '../EmptyState'
import { Skeleton } from '../Skeleton'
import { useFleet } from '../../hooks/useFleet'
import { formatDateTime } from '../../lib/datetime'
import { TRANSPORT_STATUS_LABELS, TRANSPORT_STATUS_TONES } from '../../lib/transports'
import type { Fleet, FleetTransport } from '../../types/tracking'
import { stopIcon, truckIcon } from './fleetIcons'

const TILE_URL =
  import.meta.env.VITE_MAP_TILE_URL ?? 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'

const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

const FALLBACK_CENTRE: [number, number] = [44.0, 17.8]

type Point = [number, number]

const pointOf = (latitude: string, longitude: string): Point => [
  Number(latitude),
  Number(longitude),
]

function allPoints(fleet: Fleet): Point[] {
  const points: Point[] = []

  for (const transport of fleet.transports) {
    if (transport.position) {
      points.push(pointOf(transport.position.latitude, transport.position.longitude))
    }
    for (const stop of transport.stops) {
      points.push(pointOf(stop.location.latitude, stop.location.longitude))
    }
  }

  return points
}

function boundsOf(points: Point[]): LatLngBounds | null {
  if (points.length === 0) return null

  if (points.length === 1) {
    const [latitude, longitude] = points[0] as Point

    return new LatLngBounds(
      [latitude - 0.1, longitude - 0.1],
      [latitude + 0.1, longitude + 0.1],
    )
  }

  return new LatLngBounds(points)
}

function TransportLayer({
  transport,
  timeZone,
}: {
  transport: FleetTransport
  timeZone: string
}) {
  const route = transport.stops.map((stop) =>
    pointOf(stop.location.latitude, stop.location.longitude),
  )

  return (
    <>
      {route.length > 1 && (
        <Polyline
          positions={route}
          pathOptions={{ className: 'aether-route', weight: 2, dashArray: '6 7', opacity: 0.9 }}
        />
      )}

      {transport.stops.map((stop) => (
        <Marker
          key={stop.id}
          position={pointOf(stop.location.latitude, stop.location.longitude)}
          icon={stopIcon(stop.sequence, stop.status === 'completed')}
        >
          <Tooltip direction="top">
            <span className="font-medium">
              {stop.sequence}. {stop.location.name}
            </span>
            <span className="block text-fg-muted">
              {stop.location.city} · {stop.stopType} · {stop.status.replace('_', ' ')}
            </span>
          </Tooltip>
        </Marker>
      ))}

      {transport.position && (
        <Marker
          position={pointOf(transport.position.latitude, transport.position.longitude)}
          icon={truckIcon(transport)}
        >
          <Popup>
            <TruckPopup transport={transport} timeZone={timeZone} />
          </Popup>
        </Marker>
      )}
    </>
  )
}

function TruckPopup({
  transport,
  timeZone,
}: {
  transport: FleetTransport
  timeZone: string
}) {
  const { position } = transport

  return (
    <div className="min-w-48 space-y-2">
      <Link
        to={`/transports/${transport.id}`}
        className="block rounded text-sm font-semibold text-fg-heading hover:text-brand-600 dark:hover:text-brand-300"
      >
        {transport.reference}
      </Link>

      <div className="flex flex-wrap gap-1.5">
        <Badge tone={TRANSPORT_STATUS_TONES[transport.status]} dot>
          {TRANSPORT_STATUS_LABELS[transport.status]}
        </Badge>
        {transport.isDelayed && (
          <Badge tone="warning" icon={<TriangleAlert size={12} aria-hidden />}>
            Delayed
          </Badge>
        )}
        {transport.hasException && (
          <Badge tone="error" icon={<TriangleAlert size={12} aria-hidden />}>
            Exception
          </Badge>
        )}
      </div>

      <dl className="space-y-1 text-xs">
        <div className="flex gap-1.5">
          <dt className="text-fg-subtle">Vehicle</dt>
          <dd className="text-fg">{transport.vehicle?.plate ?? 'unassigned'}</dd>
        </div>
        <div className="flex gap-1.5">
          <dt className="text-fg-subtle">Driver</dt>
          <dd className="text-fg">
            {transport.driver
              ? `${transport.driver.firstName} ${transport.driver.lastName}`
              : 'unassigned'}
          </dd>
        </div>
        {position && (
          <>
            <div className="flex gap-1.5">
              <dt className="text-fg-subtle">Last fix</dt>
              <dd className="text-fg">{formatDateTime(position.occurredAt, timeZone)}</dd>
            </div>
            <div className="flex items-center gap-1.5">
              {position.source === 'gps' ? (
                <Satellite size={11} className="text-brand-600 dark:text-brand-300" aria-hidden />
              ) : (
                <UserIcon size={11} className="text-fg-muted" aria-hidden />
              )}
              <span className="font-mono text-fg-muted">
                {position.latitude}, {position.longitude}
              </span>
            </div>
          </>
        )}
      </dl>
    </div>
  )
}

function FleetList({
  fleet,
  timeZone,
  onFocus,
}: {
  fleet: Fleet
  timeZone: string
  onFocus: (transport: FleetTransport) => void
}) {
  return (
    <ul className="divide-y divide-border">
      {fleet.transports.map((transport) => (
        <li key={transport.id}>
          <button
            type="button"
            onClick={() => onFocus(transport)}
            disabled={!transport.position}
            className="flex w-full flex-col gap-1 px-4 py-3 text-left hover:bg-surface-hover disabled:cursor-default disabled:hover:bg-transparent"
            title={
              transport.position
                ? `Centre the map on ${transport.reference}`
                : `${transport.reference} has not reported a position`
            }
          >
            <span className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-medium text-fg-heading">
                {transport.reference}
              </span>
              <Badge tone={TRANSPORT_STATUS_TONES[transport.status]} dot>
                {TRANSPORT_STATUS_LABELS[transport.status]}
              </Badge>
            </span>

            <span className="text-xs text-fg-muted">
              {transport.vehicle?.plate ?? 'no vehicle'}
              {transport.driver && ` · ${transport.driver.firstName} ${transport.driver.lastName}`}
            </span>

            <span className="flex flex-wrap items-center gap-1.5 text-xs text-fg-subtle">
              {transport.isDelayed && (
                <Badge tone="warning" icon={<TriangleAlert size={11} aria-hidden />}>
                  Delayed
                </Badge>
              )}
              {transport.hasException && (
                <Badge tone="error" icon={<TriangleAlert size={11} aria-hidden />}>
                  Exception
                </Badge>
              )}
              {transport.position ? (
                <span>Last fix {formatDateTime(transport.position.occurredAt, timeZone)}</span>
              ) : (
                <span>No position reported</span>
              )}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

export function LiveMap({ timeZone }: { timeZone: string }) {
  const fleet = useFleet()
  const [map, setMap] = useState<LeafletMap | null>(null)

  const fitted = useRef(false)
  const points = useMemo(() => (fleet.data ? allPoints(fleet.data) : []), [fleet.data])

  const recentre = useCallback(() => {
    const bounds = boundsOf(points)
    if (map && bounds) map.fitBounds(bounds, { padding: [36, 36], maxZoom: 12 })
  }, [map, points])

  useEffect(() => {
    if (fitted.current || !map || points.length === 0) return

    fitted.current = true
    recentre()
  }, [map, points, recentre])

  useEffect(() => {
    if (!map) return

    const container = map.getContainer()
    const start = () => container.classList.add('leaflet-map-zooming')
    const end = () => container.classList.remove('leaflet-map-zooming')

    map.on('zoomstart', start)
    map.on('zoomend', end)

    return () => {
      map.off('zoomstart', start)
      map.off('zoomend', end)
    }
  }, [map])

  const focus = useCallback(
    (transport: FleetTransport) => {
      if (!map || !transport.position) return

      map.flyTo(pointOf(transport.position.latitude, transport.position.longitude), 11, {
        duration: 0.6,
      })
    },
    [map],
  )

  if (fleet.isPending) {
    return <Skeleton className="h-[26rem]" />
  }

  if (fleet.error) {
    return (
      <Card>
        <CardHeader title="Live fleet map" />
        <p className="mt-3 text-sm text-error-600 dark:text-error-400">{fleet.error.message}</p>
      </Card>
    )
  }

  const { transports, unlocated, generatedAt } = fleet.data
  const plotted = transports.length - unlocated

  if (transports.length === 0) {
    return (
      <Card padded={false}>
        <CardHeader title="Live fleet map" className="p-5 md:p-6" />
        <EmptyState
          icon={Radar}
          title="Nothing on the road"
          description="Dispatch a transport and it appears here. In development, npm run gps:simulate drives the ones already moving."
        />
      </Card>
    )
  }

  return (
    <Card padded={false} className="overflow-hidden">
      <CardHeader
        title="Live fleet map"
        description={`${plotted} of ${transports.length} on the road placed · updated ${formatDateTime(generatedAt, timeZone)}`}
        action={
          <Button
            variant="secondary"
            size="sm"
            icon={<Crosshair size={15} aria-hidden />}
            onClick={recentre}
            disabled={points.length === 0}
          >
            Recentre
          </Button>
        }
        className="p-5 md:p-6"
      />

      <div className="grid border-t border-border lg:grid-cols-[1fr_17rem]">
        <div className="h-[22rem] lg:h-[26rem]">
          <MapContainer
            ref={setMap}
            center={FALLBACK_CENTRE}
            zoom={7}
            scrollWheelZoom={false}
            className="h-full w-full"
          >
            <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} maxZoom={19} />

            {transports.map((transport) => (
              <TransportLayer key={transport.id} transport={transport} timeZone={timeZone} />
            ))}
          </MapContainer>
        </div>

        <div className="max-h-[26rem] overflow-y-auto border-t border-border lg:border-l lg:border-t-0">
          <FleetList fleet={fleet.data} timeZone={timeZone} onFocus={focus} />
        </div>
      </div>

      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border px-5 py-3 text-xs text-fg-subtle md:px-6">
        <MapPinned size={12} aria-hidden />
        Routes are straight lines between stops, not driven roads.
        {unlocated > 0 && (
          <span className="text-fg-muted">
            {unlocated} {unlocated === 1 ? 'transport has' : 'transports have'} not reported a
            position and {unlocated === 1 ? 'is' : 'are'} not drawn.
          </span>
        )}
      </p>
    </Card>
  )
}
