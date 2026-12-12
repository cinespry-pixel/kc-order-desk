export const OPERATIONAL_TIMEZONE = "Asia/Kolkata";

const istDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: OPERATIONAL_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const istDateTimeFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: OPERATIONAL_TIMEZONE,
  year: "numeric",
  month: "short",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

const istTime24Formatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: OPERATIONAL_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const istWeekdayFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: OPERATIONAL_TIMEZONE,
  weekday: "short",
});

export function getIstBusinessDate(input: Date | string = new Date()): string {
  const date = typeof input === "string" ? new Date(input) : input;
  return istDateFormatter.format(date);
}

export function formatIstDateTime(input: Date | string | null | undefined): string {
  if (!input) return "—";
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "—";
  return `${istDateTimeFormatter.format(date)} IST`;
}

export function getIstTimeHHMM(input: Date = new Date()): string {
  return istTime24Formatter.format(input);
}

export function getIstIsoDayOfWeek(input: Date = new Date()): number {
  const short = istWeekdayFormatter.format(input);
  const map: Record<string, number> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };
  return map[short] ?? 1;
}

export function isWorkingDayIst(
  input: Date,
  workingDays: number[],
  holidays: string[]
): boolean {
  const day = getIstIsoDayOfWeek(input);
  const dateStr = getIstBusinessDate(input);
  return workingDays.includes(day) && !holidays.includes(dateStr);
}

export function getHoursElapsed(fromIso: string, now: Date = new Date()): number {
  const from = new Date(fromIso);
  if (Number.isNaN(from.getTime())) return 0;
  return Math.max(0, (now.getTime() - from.getTime()) / (1000 * 60 * 60));
}

export function formatPendingDuration(fromIso: string, now: Date = new Date()): string {
  const hours = getHoursElapsed(fromIso, now);
  if (hours < 1) {
    const mins = Math.max(1, Math.round(hours * 60));
    return `${mins}m`;
  }
  if (hours < 24) {
    return `${Math.floor(hours)}h`;
  }
  const days = Math.floor(hours / 24);
  const remHours = Math.floor(hours % 24);
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
}

export function isOrderOverdue(
  dueAtIso: string,
  internalStatus: string,
  isCancelled: boolean,
  shopifyFulfillmentStatus: string,
  now: Date = new Date()
): boolean {
  if (isCancelled || internalStatus === "completed" || shopifyFulfillmentStatus === "fulfilled") {
    return false;
  }
  const due = new Date(dueAtIso);
  return !Number.isNaN(due.getTime()) && now.getTime() > due.getTime();
}

export function shiftIstDateDays(baseDateStr: string, deltaDays: number): string {
  const [y, m, d] = baseDateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  return getIstBusinessDate(utc);
}
