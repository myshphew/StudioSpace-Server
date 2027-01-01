import { ObjectId } from "mongodb";
import type { z } from "zod";
import { HttpError } from "./errors.js";

/** Returns the checked value, or answers 400 with the problem for each field. */
export function check<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;

  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    if (issue.code === "unrecognized_keys") {
      for (const key of issue.keys) fields[key] = "This can't be set here.";
    } else {
      fields[String(issue.path[0] ?? "form")] ??= issue.message;
    }
  }
  const [first] = Object.values(fields);
  throw new HttpError(400, first ?? "Please check what you sent.", fields);
}

/** A MongoDB id from an address. Anything else can't exist, so it answers 404. */
export function toId(value: unknown, missing = "Not found.") {
  if (typeof value === "string" && /^[0-9a-f]{24}$/i.test(value)) return new ObjectId(value);
  throw new HttpError(404, missing);
}
