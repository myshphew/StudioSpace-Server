/** The lists around studios: categories, amenities and search tags. All kept in the database. */
import { Router } from "express";
import { amenities, categories, studios } from "./collections.js";
import { HttpError } from "./errors.js";
import { isAllowedImage } from "./images.js";
import { STARTING_AMENITIES, STARTING_CATEGORIES } from "./starting-lists.js";

const MAX_TAGS = 16;

/** Adds each item once, even when two servers start at the same moment. */
const inOrder = <T extends { _id: string }>(items: T[]) =>
  items.map((item, position) => ({
    updateOne: {
      filter: { _id: item._id },
      update: { $setOnInsert: { ...item, position } },
      upsert: true,
    },
  }));

/** Runs at every start, so a new database has categories to choose from. Fills empty lists only. */
export async function fillLists() {
  if (!(await categories.findOne())) await categories.bulkWrite(inOrder(STARTING_CATEGORIES));
  if (!(await amenities.findOne())) {
    await amenities.bulkWrite(inOrder(STARTING_AMENITIES.map((_id) => ({ _id }))));
  }
}

/** Answers 400 unless the category is in the database. */
export async function checkCategory(id: string) {
  if (await categories.findOne({ _id: id }, { projection: { _id: 1 } })) return;
  const problem = "Choose a category from the list.";
  throw new HttpError(400, problem, { category: problem });
}

/** What active studios offer, the most common first. Never a host's own words. */
async function tagsInUse(known: string[]) {
  const found = await studios
    .aggregate<{ _id: string }>([
      { $match: { status: "active" } },
      { $project: { item: { $setUnion: ["$amenities", "$equipment"] } } },
      { $unwind: "$item" },
      { $match: { item: { $in: known } } },
      { $group: { _id: "$item", uses: { $sum: 1 } } },
      { $sort: { uses: -1, _id: 1 } },
      { $limit: MAX_TAGS },
    ])
    .toArray();
  return found.map((tag) => tag._id);
}

export const listsRouter = Router();

listsRouter.get("/", async (_req, res) => {
  const order = { position: 1, _id: 1 } as const;
  const [allCategories, allAmenities] = await Promise.all([
    categories.find().sort(order).toArray(),
    amenities.find().sort(order).toArray(),
  ]);
  const names = allAmenities.map((item) => item._id);
  res.json({
    // People change these by hand, so a part may be missing or a photo may not be allowed.
    categories: allCategories.map((category) => ({
      id: category._id,
      label: category.label ?? category._id,
      blurb: category.blurb ?? "",
      image: isAllowedImage(category.image ?? "") ? category.image : null,
      imageAlt: category.imageAlt ?? "",
      equipment: category.equipment ?? [],
      samplePhotos: (category.samplePhotos ?? []).filter(isAllowedImage),
    })),
    amenities: names,
    tags: await tagsInUse([...names, ...allCategories.flatMap((c) => c.equipment ?? [])]),
  });
});
