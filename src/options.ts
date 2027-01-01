/**
 * Choices the code itself depends on. The client has the same ones in src/lib/types.ts.
 * Categories and amenities are in the database instead, see lists.ts.
 */
export const STUDIO_STATUSES = ["draft", "active", "paused", "archived"] as const;
export const CANCELLATION_POLICIES = ["flexible", "moderate", "strict"] as const;
const BOOKING_STATUSES = ["pending", "confirmed", "declined", "cancelled"] as const;
export const SORTS = ["recommended", "newest", "price-asc", "price-desc", "rating"] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export type Sort = (typeof SORTS)[number];

export const MESSAGE_SUBJECTS = ["booking", "hosting", "partnership", "feedback", "other"] as const;
export type MessageSubject = (typeof MESSAGE_SUBJECTS)[number];
