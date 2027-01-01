import { z } from "zod";
import { IMAGE_HOST_MESSAGE, isAllowedImage } from "./images.js";

/** What people may put in their own account. Other fields are refused by Better Auth. */
const profile = {
  name: z
    .string()
    .trim()
    .min(2, "Your name needs at least 2 characters.")
    .max(100, "Keep your name under 100 characters."),
  // An empty photo link means "no photo".
  image: z
    .string()
    .trim()
    .refine((value) => value === "" || isAllowedImage(value), IMAGE_HOST_MESSAGE)
    .nullish(),
  location: z.string().trim().max(100, "Keep your location under 100 characters.").nullish(),
  bio: z.string().trim().max(500, "Keep your bio under 500 characters.").nullish(),
};

export const password = z
  .string()
  .min(6, "Use at least 6 characters.")
  .max(128, "Keep your password under 128 characters.")
  .regex(/[A-Z]/, "Use at least one uppercase letter.")
  .regex(/[a-z]/, "Use at least one lowercase letter.");

/** Better Auth requests we check first, by address. */
const RULES: Record<string, z.ZodType<Record<string, unknown>>> = {
  "/sign-up/email": z.looseObject({ ...profile, password }),
  "/update-user": z.looseObject({ ...profile, name: profile.name.optional() }),
  "/change-password": z.looseObject({ newPassword: password }),
};

/** Returns the tidied-up body, or the first problem in words for the person. */
export function checkAccountRequest(path: string, body: unknown) {
  const rule = RULES[path];
  if (!rule) return null;
  const result = rule.safeParse(body ?? {});
  if (result.success) return { body: result.data };
  return { problem: result.error.issues[0]?.message ?? "Check the form and try again." };
}
