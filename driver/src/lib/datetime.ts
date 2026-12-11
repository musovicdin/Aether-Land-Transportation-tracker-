const dateTime = (timeZone: string) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone,
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })

const timeOnly = (timeZone: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false })

export function formatDateTime(iso: string | null, timeZone: string): string {
  if (!iso) return '—'
  return dateTime(timeZone).format(new Date(iso))
}

export function formatTime(iso: string | null, timeZone: string): string {
  if (!iso) return '—'
  return timeOnly(timeZone).format(new Date(iso))
}
