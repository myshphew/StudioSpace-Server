/** Opening hours and free times. Every date and time here is Dhaka time. */

const TIME_ZONE = "Asia/Dhaka";

export interface DailyHours {
  /** `HH:mm` */
  open: string;
  close: string;
}

/** Keyed by weekday, 0 = Sunday to 6 = Saturday. `null` means closed. */
export type WeeklyHours = Record<"0" | "1" | "2" | "3" | "4" | "5" | "6", DailyHours | null>;

export interface Schedule {
  weeklyHours: WeeklyHours;
  unavailableDates: string[];
  advanceWindowDays: number;
  minHours: number;
  maxHours: number;
}

/** A moment, as a date and the minutes since midnight. */
export interface Moment {
  date: string;
  minutes: number;
}

export interface TimeRange {
  startMin: number;
  endMin: number;
}

/** What the clock on the studio's wall says, wherever this server runs. */
export function nowInDhaka(at = new Date()): Moment {
  // The Swedish format happens to be exactly "yyyy-mm-dd hh:mm".
  const text = at.toLocaleString("sv-SE", {
    timeZone: TIME_ZONE,
    dateStyle: "short",
    timeStyle: "short",
  });
  const [date = "", time = ""] = text.split(" ");
  return { date, minutes: minutesOf(time) };
}

export function minutesOf(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

export function addDays(date: string, days: number) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

/** 0 = Sunday to 6 = Saturday. */
export function weekdayOf(date: string) {
  return String(new Date(`${date}T00:00:00Z`).getUTCDay()) as keyof WeeklyHours;
}

/** When the studio is open on a date, or null when it is closed. */
export function openingHours(studio: Schedule, date: string): TimeRange | null {
  if (studio.unavailableDates.includes(date)) return null;
  const day = studio.weeklyHours[weekdayOf(date)];
  return day && { startMin: minutesOf(day.open), endMin: minutesOf(day.close) };
}

/** From today up to the studio's book-ahead limit. */
export function isBookableDate(studio: Schedule, date: string, now: Moment) {
  return date >= now.date && date <= addDays(now.date, studio.advanceWindowDays);
}

/** One booking may start exactly when another ends. */
export const overlaps = (a: TimeRange, b: TimeRange) =>
  a.startMin < b.endMin && a.endMin > b.startMin;

/** The times a booking of `hours` could start, every hour from opening time. */
export function freeStarts(
  studio: Schedule,
  date: string,
  hours: number,
  busy: TimeRange[],
  now: Moment,
) {
  const open = openingHours(studio, date);
  if (!open || !isBookableDate(studio, date, now)) return [];
  const starts: number[] = [];
  for (let startMin = open.startMin; startMin + hours * 60 <= open.endMin; startMin += 60) {
    const time = { startMin, endMin: startMin + hours * 60 };
    const hasPassed = date === now.date && startMin <= now.minutes;
    if (!hasPassed && !busy.some((other) => overlaps(time, other))) starts.push(startMin);
  }
  return starts;
}
