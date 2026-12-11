function zoneOffsetMs(timeZone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);

  const value = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((part) => part.type === type)?.value ?? '0');

  const hour = value('hour') % 24;

  const asIfUtc = Date.UTC(
    value('year'),
    value('month') - 1,
    value('day'),
    hour,
    value('minute'),
    value('second'),
  );

  return asIfUtc - at.getTime();
}

export function dayRangeIn(timeZone: string, at: Date = new Date()): { start: Date; end: Date } {
  const offset = zoneOffsetMs(timeZone, at);

  const local = new Date(at.getTime() + offset);
  const localMidnight = Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate(),
  );

  const approximateStart = new Date(localMidnight - offset);
  const startOffset = zoneOffsetMs(timeZone, approximateStart);
  const start = new Date(localMidnight - startOffset);

  const nextLocalMidnight = localMidnight + 24 * 60 * 60 * 1000;
  const approximateEnd = new Date(nextLocalMidnight - startOffset);
  const end = new Date(nextLocalMidnight - zoneOffsetMs(timeZone, approximateEnd));

  return { start, end };
}
