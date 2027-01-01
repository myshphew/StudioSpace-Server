import { z } from "zod";
import type { Booking } from "./collections.js";
import type { BookingStatus } from "./options.js";
import type { Moment } from "./schedule.js";

const whole = "Use a whole number.";

/** What a creator may send. The price and the people never come from here. */
export const bookingRequest = z.strictObject({
  studioId: z.string("Choose a studio."),
  date: z.iso.date("Choose a date."),
  startMin: z.int("Choose a start time.").min(0).max(1439),
  hours: z.int(whole).min(1).max(24),
  message: z
    .string("Write your message as text.")
    .trim()
    .max(1000, "Keep your message under 1,000 characters.")
    .default(""),
});

/** What people see. The last two follow from the time and are never saved. */
export type ShownStatus = BookingStatus | "expired" | "completed";

const isAfter = (now: Moment, date: string, minutes: number) =>
  now.date > date || (now.date === date && now.minutes >= minutes);

/** True once the booked time has begun. */
export const hasStarted = (booking: Pick<Booking, "date" | "startMin">, now: Moment) =>
  isAfter(now, booking.date, booking.startMin);

export function shownStatus(booking: Booking, now: Moment): ShownStatus {
  if (booking.status === "pending" && hasStarted(booking, now)) return "expired";
  if (booking.status === "confirmed" && isAfter(now, booking.date, booking.endMin)) {
    return "completed";
  }
  return booking.status;
}
