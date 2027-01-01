import type { ObjectId } from "mongodb";
import { db } from "./db.js";
import type { BookingStatus } from "./options.js";
import type { StudioDetails } from "./studio-rules.js";

/** People are Better Auth's own records. Ids of people are saved as text. */
export interface Account {
  _id: ObjectId;
  name: string;
  email: string;
  emailVerified: boolean;
  image?: string | null;
  location?: string | null;
  bio?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface Studio extends StudioDetails {
  _id: ObjectId;
  ownerId: string;
  /** Both come from the reviews, never from the host. */
  rating: number;
  reviewCount: number;
  /** Counts booking changes, so that they happen in turn. See bookings.ts. */
  bookingTurns?: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface Review {
  _id: ObjectId;
  studioId: ObjectId;
  author: string;
  context: string;
  rating: number;
  /** `yyyy-mm-dd` */
  date: string;
  text: string;
}

export interface Booking {
  _id: ObjectId;
  reference: string;
  studioId: ObjectId;
  /** Kept with the booking, so it still reads well if the studio changes or goes away. */
  studioName: string;
  studioImage: string | null;
  studioArea: string;
  hostId: string;
  creatorId: string;
  creatorName: string;
  creatorEmail: string;
  message: string;
  /** `yyyy-mm-dd`, in Dhaka. */
  date: string;
  /** Minutes after midnight, which makes the overlap check simple. */
  startMin: number;
  endMin: number;
  hours: number;
  hourlyRate: number;
  securityDeposit: number;
  total: number;
  status: BookingStatus;
  /** Why it was closed, when neither person pressed the button themselves. */
  closedReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

/** One studio one person saved. */
export interface Favorite {
  _id: ObjectId;
  userId: string;
  studioId: ObjectId;
  createdAt: Date;
}

export const accounts = db.collection<Account>("user");
export const studios = db.collection<Studio>("studios");
export const reviews = db.collection<Review>("reviews");
export const bookings = db.collection<Booking>("bookings");
export const favorites = db.collection<Favorite>("favorites");

/** Runs at every start. Better Auth makes the indexes for its own collections. */
export async function createIndexes() {
  await Promise.all([
    studios.createIndexes([
      { key: { status: 1, category: 1 } },
      { key: { status: 1, rating: -1, reviewCount: -1 } },
      { key: { ownerId: 1, updatedAt: -1 } },
    ]),
    reviews.createIndex({ studioId: 1, date: -1 }),
    bookings.createIndexes([
      // Keeps the double-booking check fast.
      { key: { studioId: 1, date: 1, status: 1 } },
      { key: { creatorId: 1, date: -1 } },
      { key: { hostId: 1, date: -1 } },
      { key: { reference: 1 }, unique: true },
    ]),
    favorites.createIndexes([
      { key: { userId: 1, studioId: 1 }, unique: true },
      { key: { studioId: 1 } },
    ]),
  ]);
}
