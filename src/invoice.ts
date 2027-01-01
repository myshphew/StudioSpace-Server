import { readFileSync } from "node:fs";
import PDFDocument from "pdfkit";
import type { Booking } from "./collections.js";
import { LOGO } from "./logo.js";

/**
 * The letters of a name can come from several files, and the first one that has
 * a letter draws it. Instrument Sans has Latin letters, Noto Sans has Bengali.
 * Vercel only uploads files whose whole name is written out like this.
 */
const FONTS = {
  regular: [
    readFileSync(new URL("../fonts/instrument-sans-latin-400.ttf", import.meta.url)),
    readFileSync(new URL("../fonts/instrument-sans-latin-ext-400.ttf", import.meta.url)),
    readFileSync(new URL("../fonts/noto-sans-bengali-bengali-400.ttf", import.meta.url)),
  ],
  bold: [
    readFileSync(new URL("../fonts/instrument-sans-latin-700.ttf", import.meta.url)),
    readFileSync(new URL("../fonts/instrument-sans-latin-ext-700.ttf", import.meta.url)),
    readFileSync(new URL("../fonts/noto-sans-bengali-bengali-700.ttf", import.meta.url)),
  ],
};
type Weight = keyof typeof FONTS;

const INK = "#111111";
const MUTED = "#6B6B62";
const LINE = "#D8D4C9";
const ORANGE = "#FF6B35";
const LEFT = 56;
const RIGHT = 595.28 - LEFT;

export interface InvoicePeople {
  hostName: string | null;
  hostEmail: string | null;
  address: string | null;
}

const money = (amount: number) =>
  `$${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const longDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

const dayInDhaka = (moment: Date) =>
  moment.toLocaleDateString("en-US", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

/** Minutes after midnight, like "2:30 PM". */
function clock(minutes: number) {
  const hour = Math.floor(minutes / 60) % 24;
  const rest = minutes % 60;
  return `${hour % 12 || 12}${rest ? `:${String(rest).padStart(2, "0")}` : ""} ${hour < 12 ? "AM" : "PM"}`;
}

interface Style {
  size?: number;
  weight?: Weight;
  color?: string;
  /** Long text goes on to the next line here. */
  width?: number;
}

/** Writes text in any mix of the scripts above. PDFKit by itself uses one font at a time. */
class Writer {
  constructor(readonly doc: PDFKit.PDFDocument) {
    for (const weight of ["regular", "bold"] as const) {
      FONTS[weight].forEach((file, i) => doc.registerFont(`${weight}${i}`, file));
    }
  }

  private has(name: string, letter: string) {
    this.doc.font(name);
    // PDFKit keeps the font file's own object here, without describing it in its types.
    const { _font } = this.doc as unknown as {
      _font: { font: { hasGlyphForCodePoint(code: number): boolean } };
    };
    return _font.font.hasGlyphForCodePoint(letter.codePointAt(0)!);
  }

  /** Cuts text into pieces that one font can draw. */
  private pieces(text: string, weight: Weight) {
    const pieces: { font: string; text: string }[] = [];
    for (let letter of text) {
      const last = pieces.at(-1);
      const names = FONTS[weight].map((_, i) => `${weight}${i}`);
      // Staying with the same font keeps spaces and joined Bengali letters together.
      let found = [...(last ? [last.font] : []), ...names].find((name) => this.has(name, letter));
      if (!found) {
        // Marks without a shape of their own can go. Anything else, such as an emoji, shows as "?".
        if (/\p{Cf}|\p{M}/u.test(letter)) continue;
        letter = "?";
        found = names[0]!;
      }
      if (last?.font === found) last.text += letter;
      else pieces.push({ font: found, text: letter });
    }
    return pieces;
  }

  private widthOf(text: string, size: number, weight: Weight) {
    return this.pieces(text, weight).reduce(
      (sum, piece) => sum + this.doc.font(piece.font).fontSize(size).widthOfString(piece.text),
      0,
    );
  }

  private line(text: string, x: number, y: number, size: number, weight: Weight, color: string) {
    for (const piece of this.pieces(text, weight)) {
      this.doc.font(piece.font).fontSize(size).fillColor(color);
      const width = this.doc.widthOfString(piece.text);
      this.doc.text(piece.text, x, y, { lineBreak: false, baseline: "alphabetic" });
      x += width;
    }
  }

  /** Splits at spaces, and inside words that are too long for a whole line. */
  private wrap(text: string, width: number, size: number, weight: Weight) {
    const fits = (line: string) => this.widthOf(line, size, weight) <= width;
    const lines: string[] = [];
    let current = "";
    for (let word of text.split(/\s+/).filter(Boolean)) {
      if (current && fits(`${current} ${word}`)) {
        current += ` ${word}`;
        continue;
      }
      if (current) lines.push(current);
      while (!fits(word)) {
        const letters = [...word];
        let count = letters.length - 1;
        while (count > 1 && !fits(letters.slice(0, count).join(""))) count--;
        lines.push(letters.slice(0, count).join(""));
        word = letters.slice(count).join("");
      }
      current = word;
    }
    if (current) lines.push(current);
    return lines;
  }

  /** `y` is the line the letters stand on. Returns the place for the next line. */
  write(text: string, x: number, y: number, style: Style = {}) {
    const { size = 10, weight = "regular", color = INK, width = RIGHT - x } = style;
    for (const line of this.wrap(text, width, size, weight)) {
      this.line(line, x, y, size, weight, color);
      y += size * 1.5;
    }
    return y;
  }

  writeRight(text: string, y: number, style: Style = {}) {
    const { size = 10, weight = "regular", color = INK } = style;
    this.line(text, RIGHT - this.widthOf(text, size, weight), y, size, weight, color);
  }

  rule(y: number) {
    this.doc.moveTo(LEFT, y).lineTo(RIGHT, y).lineWidth(0.75).strokeColor(LINE).stroke();
  }
}

/** One A4 page that describes a confirmed booking. */
export async function makeInvoice(booking: Booking, people: InvoicePeople): Promise<Buffer> {
  // Confirming is the last change a confirmed booking gets.
  const confirmedAt = booking.updatedAt;
  const host = people.hostName ?? "The studio's host";

  const doc = new PDFDocument({
    size: "A4",
    margin: 0,
    // A font from the start, so PDFKit doesn't look for its own font files.
    font: FONTS.regular[0] as unknown as string,
    lang: "en-US",
    displayTitle: true,
    info: {
      Title: `Booking invoice ${booking.reference}`,
      Author: "StudioSpace",
      CreationDate: confirmedAt,
    },
  });
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  const page = new Writer(doc);

  doc
    .save()
    .translate(LEFT, 52)
    .scale(150 / LOGO.width);
  doc.path(LOGO.letters).fill(INK);
  doc.path(LOGO.glow).fill(ORANGE);
  doc.restore();
  page.writeRight("Booking invoice", 66, { size: 16, weight: "bold" });
  page.writeRight(booking.reference, 82, { color: MUTED });

  page.rule(112);
  const half = (RIGHT - LEFT) / 2 - 12;
  const middle = LEFT + half + 24;
  const label = (text: string, x: number, y: number) =>
    page.write(text, x, y, { size: 8.5, color: MUTED });
  const person = (title: string, name: string, email: string | null, x: number) => {
    label(title, x, 138);
    const y = page.write(name, x, 156, { size: 11, weight: "bold", width: half });
    return email ? page.write(email, x, y, { width: half }) : y;
  };
  let y = Math.max(
    person("From", host, people.hostEmail, LEFT),
    person("To", booking.creatorName, booking.creatorEmail, middle),
  );

  y += 22;
  label("Studio", LEFT, y);
  label("Booked time", middle, y);
  const studioEnd = page.write(
    people.address || booking.studioArea,
    LEFT,
    page.write(booking.studioName, LEFT, y + 18, { size: 11, weight: "bold", width: half }),
    { width: half },
  );
  const timeEnd = page.write(
    `${clock(booking.startMin)} to ${clock(booking.endMin)}, Dhaka time`,
    middle,
    page.write(longDate(booking.date), middle, y + 18, { size: 11, weight: "bold", width: half }),
    { width: half },
  );

  y = Math.max(studioEnd, timeEnd) + 30;
  label("Description", LEFT, y);
  page.writeRight("Amount", y, { size: 8.5, color: MUTED });
  page.rule(y + 10);
  y += 32;
  const hours = `${booking.hours} ${booking.hours === 1 ? "hour" : "hours"}`;
  page.write(`Studio hire, ${hours} at ${money(booking.hourlyRate)} per hour`, LEFT, y);
  page.writeRight(money(booking.total), y);
  page.rule(y + 14);
  y += 40;
  page.write("Total", LEFT, y, { size: 14, weight: "bold" });
  page.writeRight(money(booking.total), y, { size: 14, weight: "bold" });

  y += 40;
  const notes = [
    ...(booking.securityDeposit > 0
      ? [
          `The host also asks for a security deposit of ${money(booking.securityDeposit)}. It isn't part of the total.`,
        ]
      : []),
    `${host} confirmed this booking on ${dayInDhaka(confirmedAt)}.`,
    `Payment goes directly to ${host}. StudioSpace doesn't handle the money, so this invoice doesn't show whether it has been paid.`,
  ];
  for (const note of notes) y = page.write(note, LEFT, y, { color: MUTED, width: 400 }) + 5;

  page.rule(786);
  page.write("StudioSpace, Dhaka, Bangladesh", LEFT, 804, { size: 8.5, color: MUTED });
  doc.end();
  return finished;
}
