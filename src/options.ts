/** The fixed lists people can choose from. The client has the same ones in src/lib/types.ts. */
export const CATEGORIES = ["photography", "film", "podcast", "music", "art"] as const;
export const STUDIO_STATUSES = ["draft", "active", "paused", "archived"] as const;
export const CANCELLATION_POLICIES = ["flexible", "moderate", "strict"] as const;
export const BOOKING_STATUSES = ["pending", "confirmed", "declined", "cancelled"] as const;
export const SORTS = ["recommended", "newest", "price-asc", "price-desc", "rating"] as const;

export type Category = (typeof CATEGORIES)[number];
export type StudioStatus = (typeof STUDIO_STATUSES)[number];
export type CancellationPolicy = (typeof CANCELLATION_POLICIES)[number];
export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export type Sort = (typeof SORTS)[number];

export const MESSAGE_SUBJECTS = ["booking", "hosting", "partnership", "feedback", "other"] as const;
export type MessageSubject = (typeof MESSAGE_SUBJECTS)[number];
