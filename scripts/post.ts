import fs from "node:fs";
import path from "node:path";
import { MASTER_VIDEO } from "@winplaybox/video-core/core";
import { versusSplitDuration } from "@winplaybox/style-kinetic-explainer";
import { answer, CHANNEL, meta, resolve, voice } from "../src/channel";
import { dateOfPost, postNumber, slotOfPost, slotTimeISO } from "../src/schedule";
import { qaMeta, qaVideo, type Probe } from "../src/qa";
import { MIN_MEAN_DB, qaAudio, qaVoice, spaceCues, tempoToFit, VOICE, type Clip } from "../src/voice";
import { capture, loudness, meanDb, normalize, remotion, renderArgs, run, seconds } from "./media";

const args = process.argv.slice(2);
const arg = (k: string) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
if ((process.env.PUBLISH_MODE || "dry") !== "dry") throw new Error("Only dry mode is supported");
const nArg = arg("n");
const dateArg = arg("date");
if (nArg === undefined && dateArg === undefined) throw new Error("pass --n N or --date YYYY-MM-DD --slot K");
const n = nArg === undefined ? postNumber(dateArg!, Number(arg("slot") ?? 0)) : Number(nArg);
if (!Number.isInteger(n) || n < 1) throw new Error("invalid post number");

function main(): void {
  const date = dateOfPost(n);
  const slot = slotOfPost(n);
  const publishAt = slotTimeISO(date, CHANNEL.slots[slot]!);
  const tag = `post-${String(n).padStart(3, "0")}`;
  const out = path.resolve("output");
  fs.mkdirSync(out, { recursive: true });
  const props = resolve(n);
  const m = meta(n);
  const propsFile = path.join(out, `${tag}.json`);
  const lines = voice(n);
  const spec = path.join(out, `${tag}.voice.json`);
  const srcDir = `audio/${CHANNEL.id}/${tag}`;
  const audioDir = path.join("public", srcDir);
  const sourceDir = path.join(out, "voice", tag);
  fs.writeFileSync(spec, JSON.stringify(lines, null, 2));
  run(process.env.PYTHON || "python3", ["scripts/voice.py", "--spec", spec, "--out", sourceDir, "--voice", VOICE.edge, `--rate=${VOICE.rate}`, "--min-mean-db", String(MIN_MEAN_DB)]);
  fs.mkdirSync(audioDir, { recursive: true });
  for (const { file } of lines) fs.copyFileSync(path.join(sourceDir, file), path.join(audioDir, file));
  const measure = (): (Clip & { src: string })[] => lines.filter((l) => fs.existsSync(path.join(audioDir, l.file))).map((l) => {
    const f = path.join(audioDir, l.file);
    return { src: `${srcDir}/${l.file}`, file: l.file, at: l.at, dur: seconds(f), meanDb: meanDb(f) };
  });
  const videoSeconds = versusSplitDuration(props) / MASTER_VIDEO.fps;
  const tempos = tempoToFit(measure(), videoSeconds);
  for (const [file, tempo] of tempos) {
    const clip = path.join(audioDir, file);
    const fitted = `${clip}.fit.wav`;
    run("ffmpeg", ["-y", "-v", "error", "-i", clip, "-af", `atempo=${tempo}`, "-ar", "48000", "-ac", "1", fitted]);
    fs.renameSync(fitted, clip);
    console.log(`[voice] ${file} sped up x${tempo} to end inside the video`);
  }
  const clips = measure();
  const problems = [...qaMeta(m), ...qaVoice(lines, clips, videoSeconds)];
  if (problems.length) throw new Error(problems.join("\n"));
  props.voice = spaceCues(clips).map(({ src, at }) => ({ src, at }));
  fs.writeFileSync(propsFile, JSON.stringify(props, null, 2));
  fs.writeFileSync(path.join(out, `${tag}.clips.json`), JSON.stringify(clips, null, 2));
  fs.writeFileSync(path.join(out, `${tag}.meta.json`), JSON.stringify({ ...m, publishAt, channel: CHANNEL.id, n }, null, 2));
  fs.writeFileSync(path.join(out, `${tag}.answer.txt`), answer(n));
  if (!args.includes("--props-only")) {
    const video = path.join(out, `${tag}.mp4`);
    run(remotion(), renderArgs("src/index.tsx", CHANNEL.composition, video, propsFile));
    normalize(video);
    const probe = JSON.parse(capture("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height:format=duration", "-of", "json", video])) as Probe;
    const codecs = probe.streams.filter((s) => s.codec_type === "audio").map((s) => s.codec_name);
    const lufs = loudness(video);
    const issues = [...qaVideo(probe, { ...MASTER_VIDEO, seconds: videoSeconds }), ...qaAudio(codecs, meanDb(video))];
    if (Math.abs(lufs + 14) > 1) issues.push(`loudness ${lufs} LUFS (want -14 ±1)`);
    if (issues.length) throw new Error(issues.join("\n"));
  }
  console.log(`✓ ${CHANNEL.id} #${n} ${date} slot ${slot} → ${publishAt} (dry, nothing uploaded): ${m.title}`);
}
main();
