import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, freeStarts, nowInDhaka, weekdayOf, type Schedule } from "../src/schedule.js";

const open = { open: "10:00", close: "16:00" };
const studio: Schedule = {
  // 2027-01-04 is a Monday.
  weeklyHours: { "0": null, "1": open, "2": open, "3": open, "4": open, "5": open, "6": null },
  unavailableDates: ["2027-01-05"],
  advanceWindowDays: 14,
  minHours: 2,
  maxHours: 6,
};
const now = { date: "2027-01-04", minutes: 12 * 60 + 5 };
const hours = (starts: number[]) => starts.map((minutes) => minutes / 60);

test("the clock follows Dhaka, not the server", () => {
  assert.deepEqual(nowInDhaka(new Date("2027-01-01T20:30:00Z")), { date: "2027-01-02", minutes: 150 });
  assert.equal(addDays("2027-02-27", 3), "2027-03-02");
  assert.equal(weekdayOf("2027-01-04"), "1");
});

test("free times fit the opening hours, other bookings and the clock", () => {
  assert.deepEqual(hours(freeStarts(studio, "2027-01-06", 2, [], now)), [10, 11, 12, 13, 14]);
  assert.deepEqual(hours(freeStarts(studio, "2027-01-06", 6, [], now)), [10]);
  assert.deepEqual(freeStarts(studio, "2027-01-06", 7, [], now), []);
  // A booking may start exactly when another ends.
  const busy = [{ startMin: 12 * 60, endMin: 14 * 60 }];
  assert.deepEqual(hours(freeStarts(studio, "2027-01-06", 2, busy, now)), [10, 14]);
  // Today, only times that are still to come.
  assert.deepEqual(hours(freeStarts(studio, "2027-01-04", 2, [], now)), [13, 14]);
});

test("closed, past and distant days have no free times", () => {
  for (const date of ["2027-01-05", "2027-01-09", "2027-01-01", "2027-01-19"]) {
    assert.deepEqual(freeStarts(studio, date, 2, [], now), [], date);
  }
  assert.ok(freeStarts(studio, "2027-01-18", 2, [], now).length > 0);
});
