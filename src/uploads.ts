import express, { Router } from "express";
import { z } from "zod";
import { env } from "./env.js";
import { HttpError } from "./errors.js";
import { isAllowedImage } from "./images.js";
import { limitUse } from "./limits.js";
import { requireUser } from "./require-user.js";

/** True when photos can be uploaded. Without a key, people can still use photo links. */
export const photoUpload = Boolean(env.IMGBB_API_KEY);

/** Vercel refuses requests over 4.5 MB. The site shrinks larger photos before sending them. */
const MAX_SIZE = "4mb";

/** What a file really is, from its first bytes. Its name and type can say anything. */
export function isPhoto(file: Buffer) {
  const starts = (...bytes: number[]) => file.subarray(0, bytes.length).equals(Buffer.from(bytes));
  return (
    starts(0xff, 0xd8, 0xff) || // JPG
    starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) || // PNG
    (file.toString("latin1", 0, 4) === "RIFF" && file.toString("latin1", 8, 12) === "WEBP")
  );
}

const imgbbAnswer = z.object({ data: z.object({ url: z.string().refine(isAllowedImage) }) });

/** Saves a photo at imgbb. The key stays on the server and out of the logs. */
async function sendToImgbb(photo: Buffer) {
  const form = new FormData();
  form.set("image", new Blob([new Uint8Array(photo)]), "photo");
  const address = new URL("https://api.imgbb.com/1/upload");
  address.searchParams.set("key", env.IMGBB_API_KEY!);

  let problem: string;
  try {
    const res = await fetch(address, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(20_000),
    });
    const answer = imgbbAnswer.safeParse(await res.json().catch(() => null));
    if (res.ok && answer.success) return answer.data.data.url;
    problem = `answered ${res.status}`;
  } catch (error) {
    problem = error instanceof Error ? error.name : "failed";
  }
  console.error(`Photo upload: imgbb ${problem}.`);
  throw new HttpError(502, "The photo couldn't be saved. Please try again in a moment.");
}

export const uploadsRouter = Router();

/** The body is the photo itself. Answers with its web address. */
uploadsRouter.post(
  "/",
  requireUser,
  (_req, _res, next) => {
    if (photoUpload) return next();
    throw new HttpError(503, "Photo upload isn't switched on yet. Use a photo link instead.");
  },
  express.raw({ type: () => true, limit: MAX_SIZE }),
  async (req, res) => {
    if (!Buffer.isBuffer(req.body) || !isPhoto(req.body)) {
      throw new HttpError(400, "Choose a JPG, PNG or WebP photo.");
    }
    await limitUse(`uploads:${req.user!.id}`, 60, 60);
    res.status(201).json({ url: await sendToImgbb(req.body) });
  },
);
