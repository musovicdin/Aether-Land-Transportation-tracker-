import { DivIcon } from 'leaflet'

import type { FleetTransport } from '../../types/tracking'

const TRUCK = `
<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
  <rect x="1" y="7" width="12" height="8" rx="1.5" />
  <path d="M13 9h4.2l2.8 3.2V15H13z" />
  <circle cx="6" cy="17" r="2.1" />
  <circle cx="17" cy="17" r="2.1" />
</svg>`

type Tone = 'normal' | 'delayed' | 'exception'

function toneOf(transport: FleetTransport): Tone {
  if (transport.hasException) return 'exception'
  if (transport.isDelayed) return 'delayed'

  return 'normal'
}

export function truckIcon(transport: FleetTransport): DivIcon {
  const tone = toneOf(transport)
  const condition =
    tone === 'exception' ? ' — exception reported' : tone === 'delayed' ? ' — delayed' : ''

  const badge = tone === 'normal' ? '' : '<i class="aether-truck__badge" aria-hidden="true">!</i>'

  return new DivIcon({
    className: 'aether-truck-icon',
    html: `<span class="aether-truck aether-truck--${tone}" title="${transport.reference}${condition}">${TRUCK}${badge}</span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -16],
  })
}

export function stopIcon(sequence: number, served: boolean): DivIcon {
  return new DivIcon({
    className: 'aether-stop-icon',
    html: `<span class="aether-stop${served ? ' aether-stop--served' : ''}">${sequence}</span>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  })
}
