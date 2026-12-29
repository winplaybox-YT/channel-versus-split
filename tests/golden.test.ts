import { compareVideo, frameScores, metadataBytes, type VideoMetrics } from "../src/golden";

const media: VideoMetrics = {
  contract: { codec: "h264", width: 1080, height: 1920, fps: "30/1", pixelFormat: "yuv420p", audio: "aac", channels: 2, sampleRate: "48000" },
  frames: 2, videoSeconds: 2 / 30, audioSeconds: 2 / 30, lufs: -14,
};

test("checks every overlapping frame and measures audio and video separately", () => {
  const ssim = frameScores("n:1 Y:1 U:1 V:1 All:1.000000 (inf)\nn:2 Y:1 U:1 V:1 All:0.980000 (12.3)");
  expect(ssim).toEqual([1, 0.98]);
  expect(compareVideo(media, media, ssim)).toEqual([]);
  expect(compareVideo({ ...media, frames: 3, videoSeconds: 3 / 30, audioSeconds: 0.1 }, media, ssim)).toEqual([]);
  expect(compareVideo(media, media, frameScores(""))).toContain("not every overlapping frame was compared");
  expect(compareVideo({ ...media, lufs: -12, audioSeconds: 0.2, videoSeconds: 0.2, contract: { ...media.contract, channels: 1 } }, media, [0.94, 1]))
    .toEqual(["ffprobe contracts differ", "video duration differs by more than one frame", "audio duration differs by more than one frame",
      "one or more frames below 0.98 SSIM", "minimum SSIM below 0.95", "loudness outside −14 ±1 LUFS"]);
});

test("can check Remotion video metrics separately from frame determinism", () => {
  expect(compareVideo(media, media)).toEqual([]);
  expect(compareVideo({ ...media, videoSeconds: 0.2 }, media)).toContain("video duration differs by more than one frame");
});

test("metadata preserves bytes and normalizes the legacy default for madeForKids", () => {
  const meta = { title: "A", description: "B\n", tags: ["C", "D"], caption: "E", language: "hi", categoryId: "28" };
  expect(metadataBytes(meta)).toBe('{"title":"A","description":"B\\n","tags":["C","D"],"caption":"E","madeForKids":false}');
  expect(metadataBytes({ ...meta, madeForKids: false })).toBe(metadataBytes(meta));
  expect(metadataBytes({ ...meta, tags: ["D", "C"] })).not.toBe(metadataBytes(meta));
  expect(metadataBytes({ ...meta, madeForKids: true })).not.toBe(metadataBytes(meta));
});
