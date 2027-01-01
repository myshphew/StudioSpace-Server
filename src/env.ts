import { z } from "zod";
import { password } from "./account-rules.js";

/** An empty line in .env (`GOOGLE_CLIENT_ID=`) counts as "not set". */
const optional = z
  .string()
  .optional()
  .transform((value) => value || undefined);

const schema = z
  .object({
    PORT: z.coerce.number().int().positive().default(4000),
    TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),
    MONGODB_URI: z
      .string()
      .regex(/^mongodb(\+srv)?:\/\//, "must start with mongodb:// or mongodb+srv://"),
    BETTER_AUTH_SECRET: z.string().min(32, "must be at least 32 characters"),
    BETTER_AUTH_URL: z
      .url()
      .refine((url) => !url.endsWith("/"), "must not end with a slash"),
    GOOGLE_CLIENT_ID: optional,
    GOOGLE_CLIENT_SECRET: optional,
    IMGBB_API_KEY: optional,
    TEST_LOGIN_PASSWORD: optional.pipe(password.optional()),
  })
  .refine((env) => Boolean(env.GOOGLE_CLIENT_ID) === Boolean(env.GOOGLE_CLIENT_SECRET), {
    path: ["GOOGLE_CLIENT_ID"],
    message: "set both Google values, or neither",
  });

const result = schema.safeParse(process.env);

if (!result.success) {
  // Names and reasons only, never the values: these are secrets.
  const problems = result.error.issues.map(
    (issue) => `  - ${issue.path.join(".")}: ${issue.message}`,
  );
  console.error(`Check the settings in .env (see .env.example):\n${problems.join("\n")}`);
  process.exit(1);
}

export const env = result.data;
