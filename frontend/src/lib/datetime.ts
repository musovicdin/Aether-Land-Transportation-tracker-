export function formatDate(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeZone,
  }).format(new Date(iso))
}

export function formatDateTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  }).format(new Date(iso))
}

export function formatRelative(iso: string): string {
  const diffMs = new Date(iso).getTime() - Date.now()
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })

  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['day', 86_400_000],
    ['hour', 3_600_000],
    ['minute', 60_000],
  ]

  for (const [unit, ms] of units) {
    if (Math.abs(diffMs) >= ms) return formatter.format(Math.round(diffMs / ms), unit)
  }

  return formatter.format(0, 'minute')
}

export function listTimeZones(): string[] {
  try {
    return Intl.supportedValuesOf('timeZone')
  } catch {
    return ['UTC', 'Europe/Sarajevo', 'Europe/Vienna', 'Europe/Berlin', 'America/New_York']
  }
}

function zoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant)

  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0)

  const asUtc = Date.UTC(
    read('year'),
    read('month') - 1,
    read('day'),
    read('hour') % 24,
    read('minute'),
    read('second'),
  )

  return asUtc - instant.getTime()
}

export function zonedLocalToIso(local: string, timeZone: string): string {
  const naive = new Date(`${local.length === 16 ? local : local.slice(0, 16)}:00Z`)

  const firstPass = new Date(naive.getTime() - zoneOffsetMs(naive, timeZone))

  return new Date(naive.getTime() - zoneOffsetMs(firstPass, timeZone)).toISOString()
}

export function isoToZonedLocal(iso: string, timeZone: string): string {
  const instant = new Date(iso)
  const shifted = new Date(instant.getTime() + zoneOffsetMs(instant, timeZone))

  return shifted.toISOString().slice(0, 16)
}
