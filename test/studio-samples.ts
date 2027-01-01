import assert from "node:assert/strict";
import type { Person } from "./helpers.js";

const EVERY_DAY = { open: "09:00", close: "21:00" };

/** A complete studio, as the Add Studio form sends it. */
export const STUDIO = {
  name: "North Light Loft",
  tagline: "A bright loft for portraits.",
  description: "Big windows and white walls.",
  category: "photography",
  city: "Dhaka",
  area: "Banani",
  address: "House 7, Road 11, Banani",
  capacity: 8,
  sizeSqft: 700,
  hourlyRate: 40,
  securityDeposit: 80,
  minHours: 2,
  maxHours: 8,
  cancellationPolicy: "moderate",
  images: ["https://images.unsplash.com/photo-1471341971476-ae15ff5dd4ea?w=1600"],
  equipment: ["Softboxes"],
  amenities: ["Wi-Fi", "Parking"],
  weeklyHours: {
    "0": EVERY_DAY,
    "1": EVERY_DAY,
    "2": EVERY_DAY,
    "3": EVERY_DAY,
    "4": EVERY_DAY,
    "5": EVERY_DAY,
    "6": EVERY_DAY,
  },
  unavailableDates: [] as string[],
  advanceWindowDays: 60,
  status: "active",
};

export async function addStudio(host: Person, changes: Record<string, unknown> = {}) {
  const res = await host.post("/api/studios", { ...STUDIO, ...changes });
  const body = await res.json();
  assert.equal(res.status, 201, JSON.stringify(body));
  return body.studio as { id: string; ownerId: string };
}
