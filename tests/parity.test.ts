import { versusSplitDuration } from "@winplaybox/style-kinetic-explainer";
import { answer, meta, resolve, voice } from "../src/channel";
import { dateOfPost, postNumber, SLOTS, slotOfPost, slotTimeISO } from "../src/schedule";
import golden from "./golden/posts.json";

describe("pinned Remotion parity (posts 1–60)", () => {
  it.each(golden.posts)("post $n", (expected) => {
    const { n, date, slot, publishAt } = expected;
    expect(dateOfPost(n)).toBe(date);
    expect(slotOfPost(n)).toBe(slot);
    expect(postNumber(date, slot)).toBe(expected.postNumber);
    expect(slotTimeISO(date, SLOTS[slot]!)).toBe(publishAt);
    expect(meta(n)).toEqual(expected.meta);
    expect(answer(n)).toBe(expected.answer);
    expect(resolve(n)).toEqual({ ...expected.props, frameFades: true });
    expect(voice(n)).toEqual(expected.voice);
    expect(versusSplitDuration(resolve(n))).toBe(expected.duration);
  });
});
