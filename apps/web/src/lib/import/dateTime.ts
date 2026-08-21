export interface TimeOfDay {
  hours: number;
  minutes: number;
  seconds: number;
}

const TIME_STRING_RE = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?$/i;

/** Parses a DATE-mapped cell. `XLSX.read`'s `cellDates: true` already turns
 * genuinely date-formatted cells into JS Date objects, so the string/number
 * branches here only cover a DATE column that was stored as plain text (or,
 * rarely, an unconverted Excel serial number). */
export function parseDateCell(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;

    const direct = new Date(trimmed);
    if (!Number.isNaN(direct.getTime())) return direct;

    const slashMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
    if (slashMatch && slashMatch[1] && slashMatch[2] && slashMatch[3]) {
      const [, dayStr, monthStr, yearStr] = slashMatch;
      const year = yearStr.length === 2 ? 2000 + Number(yearStr) : Number(yearStr);
      // Ambiguous day/month order in a bare "DD/MM/YYYY" vs "MM/DD/YYYY"
      // string -- assumes day-first. Cells actually formatted as dates in
      // Excel never reach this branch (handled by the Date-instance case
      // above via cellDates).
      const date = new Date(year, Number(monthStr) - 1, Number(dayStr));
      if (!Number.isNaN(date.getTime())) return date;
    }
    return null;
  }

  if (typeof value === "number") {
    // Unconverted Excel serial date (days since 1899-12-30).
    const epoch = Date.UTC(1899, 11, 30);
    return new Date(epoch + value * 86400000);
  }

  return null;
}

/** Parses a TIME-mapped cell into hours/minutes/seconds. */
export function parseTimeCell(value: unknown): TimeOfDay | null {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return { hours: value.getHours(), minutes: value.getMinutes(), seconds: value.getSeconds() };
  }

  if (typeof value === "string") {
    const match = value.trim().match(TIME_STRING_RE);
    if (!match) return null;
    let hours = Number(match[1]);
    const minutes = Number(match[2]);
    const seconds = match[3] ? Number(match[3]) : 0;
    const meridiem = match[4]?.toLowerCase();
    if (meridiem === "pm" && hours < 12) hours += 12;
    if (meridiem === "am" && hours === 12) hours = 0;
    return { hours, minutes, seconds };
  }

  if (typeof value === "number" && value >= 0 && value < 1) {
    // Excel time-only serial value: fraction of a 24h day.
    const totalSeconds = Math.round(value * 86400);
    return {
      hours: Math.floor(totalSeconds / 3600),
      minutes: Math.floor((totalSeconds % 3600) / 60),
      seconds: totalSeconds % 60,
    };
  }

  return null;
}

/** Combines a parsed DATE and TIME into one ISO timestamp. Missing pieces
 * default rather than block the row: no date defaults to today (the import
 * moment), no time defaults to midnight -- both are correctable afterward
 * from the Transactions page, and blocking the whole row loses the qty/
 * price data for no good reason. */
export function combineDateAndTime(date: Date | null, time: TimeOfDay | null): string {
  const base = date ?? new Date();
  const combined = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    time?.hours ?? 0,
    time?.minutes ?? 0,
    time?.seconds ?? 0,
  );
  return combined.toISOString();
}
