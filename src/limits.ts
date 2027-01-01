import type { Request } from "express";
import { limits } from "./collections.js";
import { HttpError } from "./errors.js";

/**
 * Counts one use of `key` and returns how many seconds to wait when there were
 * more than `max` in this time, or 0. Counted in the database, so the limit also
 * holds when the host runs several copies of this server.
 */
export async function countUse(key: string, max: number, minutes: number) {
  const running = { $gt: ["$expiresAt", "$$NOW"] };
  const saved = await limits.findOneAndUpdate(
    { _id: key },
    [
      {
        $set: {
          count: { $cond: [running, { $add: ["$count", 1] }, 1] },
          expiresAt: { $cond: [running, "$expiresAt", { $add: ["$$NOW", minutes * 60_000] }] },
        },
      },
    ],
    { upsert: true, returnDocument: "after" },
  );
  if (!saved || saved.count <= max) return 0;
  return Math.max(1, Math.ceil((saved.expiresAt.getTime() - Date.now()) / 1000));
}

/** Like "5 minutes". Rounded up, so trying again then always works. */
export function waitingTime(seconds: number) {
  const minutes = Math.ceil(seconds / 60);
  const [count, unit] = minutes < 60 ? [minutes, "minute"] : [Math.ceil(minutes / 60), "hour"];
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

/** Answers 429 when `key` was used more than `max` times. */
export async function limitUse(key: string, max: number, minutes: number) {
  const seconds = await countUse(key, max, minutes);
  if (seconds > 0) {
    throw new HttpError(429, `That's a lot at once. Please try again in ${waitingTime(seconds)}.`);
  }
}

/**
 * The visitor's address. One home or office shares the first half of an IPv6
 * address, and can change the rest at will, so only that half counts.
 */
export function addressOf(req: Pick<Request, "ip">) {
  const ip = (req.ip ?? "unknown").replace(/^::ffff:/, "");
  return ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip;
}
