import { dateOfPost, dueSlots, postNumber, SLOTS, slotOfPost, slotTimeISO, startDate } from "../src/schedule";
import golden from "./golden/posts.json";

describe("schedule parity with pinned Remotion (posts 1–60)", () => {
  it.each(golden.posts)("post $n", ({ n, date, slot, publishAt }) => {
    expect(dateOfPost(n)).toBe(date);
    expect(slotOfPost(n)).toBe(slot);
    expect(postNumber(date, slot)).toBe(n);
    expect(slotTimeISO(date, SLOTS[slot]!)).toBe(publishAt);
  });
});

test("dry due window includes both IST slots at +30 min, not at +90 min", () => {
  expect(dueSlots(Date.parse("2099-01-01T07:00:00Z"))).toEqual([{ n: 1, date: "2099-01-01", slot: 0, publishAt: "2099-01-01T07:30:00.000Z" }]);
  expect(dueSlots(Date.parse("2099-01-01T14:00:00Z"))).toEqual([{ n: 2, date: "2099-01-01", slot: 1, publishAt: "2099-01-01T14:30:00.000Z" }]);
  expect(dueSlots(Date.parse("2099-01-01T06:00:00Z"))).toEqual([]);
});

test("dry due emits nothing before the start date and rejects invalid slots", () => {
  expect(dueSlots(Date.parse("2026-12-28T07:00:00Z"))).toEqual([]);
  expect(() => postNumber("2099-01-01", 2)).toThrow("out of range");
  expect(() => postNumber("2098-12-31", 0)).toThrow("before startDate");
});

test("uses the legacy start variable directly or through REPO_VARS", () => {
  const env = { ...process.env };
  try {
    process.env.REPO_VARS = '{"START_VERSUS_SPLIT":"2026-12-28"}';
    expect(startDate()).toBe("2026-12-28");
    process.env.START_VERSUS_SPLIT = "2026-12-29";
    expect(dateOfPost(3)).toBe("2026-12-30");
  } finally {
    process.env = env;
  }
});
