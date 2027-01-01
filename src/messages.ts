import { Router } from "express";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { messages, subscribers } from "./collections.js";
import { addressOf, limitUse } from "./limits.js";
import { MESSAGE_SUBJECTS } from "./options.js";
import { check } from "./validate.js";

const email = z
  .string("Add your email address.")
  .trim()
  .toLowerCase()
  .max(254, "This email address is too long.")
  .pipe(z.email("Enter a valid email address."));

const newsletter = z.strictObject({ email });

const contact = z.strictObject({
  name: z
    .string("Add your name.")
    .trim()
    .min(2, "Your name needs at least 2 characters.")
    .max(100, "Keep your name under 100 characters."),
  email,
  subject: z.enum(MESSAGE_SUBJECTS, "Choose a subject."),
  message: z
    .string("Write your message.")
    .trim()
    .min(10, "Write at least 10 characters.")
    .max(5_000, "Keep your message under 5,000 characters."),
});

/** The two forms anyone can send without an account, so both have strict limits. */
export const messagesRouter = Router();

/** Everyone together may send this much a day, even from many addresses. */
const limitEveryone = (form: string) => limitUse(`${form}:everyone`, 500, 24 * 60);

messagesRouter.post("/newsletter", async (req, res) => {
  const subscriber = check(newsletter, req.body ?? {});
  await limitUse(`newsletter:${addressOf(req)}`, 10, 60);
  await limitEveryone("newsletter");
  // The same answer for a known address, so nobody can find out who is on the list.
  await subscribers.updateOne(
    { email: subscriber.email },
    { $setOnInsert: { _id: new ObjectId(), createdAt: new Date() } },
    { upsert: true },
  );
  res.status(201).json({ ok: true });
});

messagesRouter.post("/contact", async (req, res) => {
  const message = check(contact, req.body ?? {});
  await limitUse(`contact:${addressOf(req)}`, 5, 60);
  await limitEveryone("contact");
  await messages.insertOne({ _id: new ObjectId(), ...message, createdAt: new Date() });
  res.status(201).json({ ok: true });
});
