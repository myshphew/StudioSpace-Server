import { z } from "zod";
import { IMAGE_HOST_MESSAGE, isAllowedImage } from "./images.js";
import { CANCELLATION_POLICIES, SORTS, STUDIO_STATUSES } from "./options.js";
import { minutesOf } from "./schedule.js";

const text = (name: string, max: number) =>
  z.string(`${name} is missing.`).trim().max(max, `${name} can have up to ${max} characters.`);

const whole = (name: string, min: number, max: number) =>
  z
    .int(`${name} must be a whole number.`)
    .min(min, `${name} must be at least ${min}.`)
    .max(max, `${name} can be up to ${max.toLocaleString("en-US")}.`);

const tags = (name: string) =>
  z
    .array(text(name, 60).min(1, `${name} can't have empty entries.`), `${name} is missing.`)
    .max(40, `${name} can have up to 40 entries.`)
    .transform((list) => [...new Set(list)]);

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use times like 09:00.");
const day = z
  .strictObject({ open: time, close: time })
  .refine((hours) => hours.open < hours.close, "Opening time must come before closing time.")
  .nullable();

/** Looks like a category. Whether it exists is checked in the database, see lists.ts. */
const category = z
  .string("Choose a category from the list.")
  .regex(/^[a-z0-9-]{1,40}$/, "Choose a category from the list.");

/** Everything a host may set. Unknown fields are refused, so nobody can set an owner or rating. */
const studioDetails = z
  .strictObject({
    name: text("The studio name", 100).min(2, "The studio name needs at least 2 characters."),
    tagline: text("The tagline", 160),
    description: text("The description", 5_000),
    category,
    city: text("The city", 60).min(2, "Add the city."),
    area: text("The area", 60),
    address: text("The address", 200),
    capacity: whole("Capacity", 1, 500),
    sizeSqft: whole("Size", 50, 100_000),
    hourlyRate: whole("The hourly rate", 1, 10_000),
    securityDeposit: whole("The security deposit", 0, 50_000),
    minHours: whole("The shortest booking", 1, 12),
    maxHours: whole("The longest booking", 1, 12),
    cancellationPolicy: z.enum(CANCELLATION_POLICIES, "Choose a cancellation policy."),
    images: z
      .array(z.string().refine(isAllowedImage, IMAGE_HOST_MESSAGE), "Photos are missing.")
      .max(10, "Add up to 10 photos.")
      .transform((list) => [...new Set(list)]),
    equipment: tags("Equipment"),
    amenities: tags("Amenities"),
    weeklyHours: z.strictObject(
      { "0": day, "1": day, "2": day, "3": day, "4": day, "5": day, "6": day },
      "Opening hours are missing.",
    ),
    unavailableDates: z
      .array(z.iso.date("Use real dates."), "Closed dates are missing.")
      .max(366, "Add up to 366 closed dates.")
      .transform((list) => [...new Set(list)].sort()),
    advanceWindowDays: whole("The book-ahead window", 7, 365),
    status: z.enum(STUDIO_STATUSES, "Choose a status from the list."),
  })
  .superRefine((studio, ctx) => {
    const problem = (field: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [field], message });

    if (studio.maxHours < studio.minHours) {
      problem("maxHours", "The longest booking can't be shorter than the shortest one.");
    }
    // A draft may be unfinished. Everything else needs the full picture.
    if (studio.status === "draft") return;
    if (!studio.area) problem("area", "Add the area, so people can find you.");
    if (!studio.tagline) problem("tagline", "Add a tagline.");
    if (!studio.description) problem("description", "Describe your space.");
    if (studio.images.length === 0) problem("images", "Add at least one photo.");
    const isLongEnough = Object.values(studio.weeklyHours).some(
      (hours) =>
        hours && minutesOf(hours.close) - minutesOf(hours.open) >= studio.minHours * 60,
    );
    if (!isLongEnough) {
      problem("weeklyHours", "Open at least one day for as long as your shortest booking.");
    }
  });

export type StudioDetails = z.output<typeof studioDetails>;
export const STUDIO_FIELDS = Object.keys(studioDetails.shape) as (keyof StudioDetails)[];
export { studioDetails };

const number = (max: number) => z.coerce.number("Use a number.").min(0).max(max);

/** The Explore page's search and filters, as they arrive in the address. */
export const studioSearch = z
  .record(z.string(), z.unknown())
  // `?category=` means no category.
  .transform((query) => Object.fromEntries(Object.entries(query).filter(([, v]) => v !== "")))
  .pipe(
    z.object({
      search: z.string().trim().max(100).optional(),
      location: z.string().trim().max(100).optional(),
      category: category.optional(),
      maxPrice: number(1_000_000).optional(),
      minCapacity: number(1_000).optional(),
      minRating: number(5).optional(),
      amenities: z
        .string()
        .max(500)
        .transform((list) => list.split(",").map((item) => item.trim()).filter(Boolean))
        .optional(),
      date: z.iso.date("Use a real date.").optional(),
      sort: z.enum(SORTS, "Choose a sort order from the list.").default("recommended"),
      limit: z.coerce.number("Use a number.").int().min(1).max(48).default(24),
      page: z.coerce.number("Use a number.").int().min(1).max(1_000).default(1),
    }),
  );

export type StudioSearch = z.output<typeof studioSearch>;
