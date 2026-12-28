import fs from "node:fs";
import path from "node:path";
import type { PostMeta } from "../src/channel";
import type { VoiceLine } from "../src/voice";

const id = "versus-split";
const load = (module: string) => require(path.resolve(module));
const legacy = load("channels/channels") as {
  CHANNELS: Record<string, { slots: string[]; resolve(n: number): Record<string, unknown>; voice(n: number): VoiceLine[]; answer(n: number): string; meta(n: number): PostMeta }>;
  dateOfPost(id: string, n: number): string;
  postNumber(id: string, date: string, slot: number): number;
  slotTimeISO(date: string, slot: string): string;
};
const channel = legacy.CHANNELS[id]!;
const { versusSplitDuration } = load("engines/versus-split/src/model") as { versusSplitDuration(props: unknown): number };
const { spaceCues } = load("scripts/voice-timing") as {
  spaceCues(clips: { src: string; at: number; dur: number }[]): { src: string; at: number }[];
};
const clipsFile = process.argv[3];
const post = (n: number) => {
  const date = legacy.dateOfPost(id, n);
  const slot = (n - 1) % channel.slots.length;
  const schedule = { n, date, slot, postNumber: legacy.postNumber(id, date, slot), publishAt: legacy.slotTimeISO(date, channel.slots[slot]!) };
  const props = channel.resolve(n);
  const voice = channel.voice(n);
  if (clipsFile) {
    const measured = JSON.parse(fs.readFileSync(clipsFile, "utf8")) as { file: string; dur: number }[];
    const tag = `post-${String(n).padStart(3, "0")}`;
    const clips = voice.map((line) => {
      const clip = measured.find(({ file }) => file === line.file);
      if (!clip) throw new Error(`missing Edge WAV duration for ${line.file}`);
      return { src: `audio/${id}/${tag}/${line.file}`, at: line.at, dur: clip.dur };
    });
    props.voice = spaceCues(clips).map(({ src, at }) => ({ src, at }));
  }
  return { ...schedule, props, duration: versusSplitDuration(props), meta: channel.meta(n), answer: channel.answer(n), voice };
};

const n = Number(process.argv[2]);
process.stdout.write(JSON.stringify(n ? post(n) : { posts: Array.from({ length: 60 }, (_, i) => post(i + 1)) }));
