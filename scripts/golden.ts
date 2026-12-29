import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { MASTER_VIDEO } from "@winplaybox/video-core/core";
import { CHANNEL } from "../src/channel";
import { compareVideo, metadataBytes, type VideoMetrics } from "../src/golden";
import { capture, loudness, normalize, remotion, renderArgs, run } from "./media";

const root = process.cwd();
const reference = process.env.LEGACY_REFERENCE;
if (!reference) throw new Error("Set LEGACY_REFERENCE through scripts/golden.sh");
const out = path.resolve("output/golden");
fs.mkdirSync(out, { recursive: true });
const tsx = path.resolve("node_modules/.bin/tsx");
const legacyScript = path.resolve("scripts/read-legacy.ts");
const posts = process.argv.length > 2 ? process.argv.slice(2).map(Number) : [1, 2, 10, 20, 30];
if (posts.some((n) => !Number.isSafeInteger(n) || n < 1)) throw new Error("Golden requires positive fixture post numbers");

const render = (cwd: string, bundle: string, video: string, props: string) => new Promise<void>((resolve, reject) => {
  const log = fs.openSync(`${video}.log`, "w");
  const child = spawn(remotion(cwd), renderArgs(bundle, CHANNEL.composition, video, props), { cwd, stdio: ["ignore", log, log] });
  fs.closeSync(log);
  child.once("error", reject);
  child.once("exit", (code) => code === 0 ? resolve() : reject(new Error(`Render failed (${code}): ${video}.log`)));
});
const renderStill = (bundle: string, file: string, props: string, frame: number) =>
  run(remotion(), ["still", bundle, CHANNEL.composition, file, `--props=${props}`, `--frame=${frame}`, "--log=error"]);

interface ProbeStream {
  codec_type: string; codec_name: string; width: number; height: number; avg_frame_rate: string; pix_fmt: string;
  channels: number; sample_rate: string; nb_frames: string; duration: string;
}
function metrics(file: string): VideoMetrics {
  const { streams } = JSON.parse(capture("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height,avg_frame_rate,pix_fmt,channels,sample_rate,nb_frames,duration", "-of", "json", file])) as { streams: ProbeStream[] };
  const [video] = streams.filter((s) => s.codec_type === "video");
  const [audio] = streams.filter((s) => s.codec_type === "audio");
  if (!video || !audio || streams.length !== 2) throw new Error(`Expected one video and one audio stream: ${file}`);
  const contract = { codec: video.codec_name, width: video.width, height: video.height, fps: video.avg_frame_rate, pixelFormat: video.pix_fmt,
    audio: audio.codec_name, channels: audio.channels, sampleRate: audio.sample_rate };
  const expected = { codec: "h264", width: 1080, height: 1920, fps: "30/1", audio: "aac" };
  for (const [key, value] of Object.entries(expected)) {
    if (contract[key as keyof typeof expected] !== value) throw new Error(`Unexpected ffprobe ${key}: ${file}`);
  }
  if (!(audio.channels > 0) || !(Number(audio.sample_rate) > 0)) throw new Error(`Invalid audio contract: ${file}`);
  return { contract, frames: Number(video.nb_frames), videoSeconds: Number(video.duration), audioSeconds: Number(audio.duration), lufs: loudness(file) };
}

async function main(legacy: string): Promise<void> {
  const files = posts.map((n) => {
    const tag = `post-${String(n).padStart(3, "0")}`;
    run(tsx, ["scripts/post.ts", "--n", String(n), "--props-only"]);
    const legacyPost = JSON.parse(capture(tsx, [legacyScript, String(n), path.resolve("output", `${tag}.clips.json`)], legacy));
    const currentMeta = JSON.parse(fs.readFileSync(path.resolve("output", `${tag}.meta.json`), "utf8"));
    const currentAnswer = fs.readFileSync(path.resolve("output", `${tag}.answer.txt`), "utf8");
    const ours = path.resolve("output", `${tag}.json`);
    const theirs = path.join(out, `${tag}.legacy.json`);
    fs.writeFileSync(theirs, JSON.stringify(legacyPost.props));
    fs.writeFileSync(path.join(out, `${tag}.legacy.meta.json`), JSON.stringify(legacyPost.meta));
    const wav = path.join("public", "audio", CHANNEL.id, tag);
    fs.cpSync(path.resolve(wav), path.join(legacy, wav), { recursive: true });
    return { n, tag, ours, theirs, metaEqual: metadataBytes(currentMeta) === metadataBytes(legacyPost.meta), answerEqual: currentAnswer === legacyPost.answer };
  });
  const newBundle = path.join(out, "bundle");
  const oldBundle = path.join(out, "legacy-bundle");
  run(remotion(), ["bundle", "src/index.tsx", "--out-dir", newBundle, "--log=error"]);
  run(remotion(legacy), ["bundle", "apps/studio/src/remotion/index.ts", "--out-dir", oldBundle, "--log=error"], legacy);

  const summary = path.join(out, "results.json");
  const results: { n: number; current: VideoMetrics; legacy: VideoMetrics; deterministicFrames: number; metaEqual: boolean; answerEqual: boolean; issues: string[] }[] = [];
  fs.writeFileSync(summary, "[]\n");
  for (const { n, tag, ours, theirs, metaEqual, answerEqual } of files) {
    const ourVideo = path.join(out, `${tag}.mp4`);
    const legacyVideo = path.join(out, `${tag}.legacy.mp4`);
    console.log(`Rendering fixture #${n} in both repos and checking deterministic channel frames…`);
    await render(root, newBundle, ourVideo, ours);
    await render(legacy, oldBundle, legacyVideo, theirs);
    normalize(ourVideo);
    normalize(legacyVideo);
    const current = metrics(ourVideo), old = metrics(legacyVideo);
    const props = JSON.parse(fs.readFileSync(ours, "utf8")) as { introSeconds: number; playSeconds: number; climaxSeconds: number };
    const playStart = Math.round(props.introSeconds * MASTER_VIDEO.fps);
    const climaxFrame = playStart + Math.round((props.playSeconds - props.climaxSeconds) * MASTER_VIDEO.fps);
    const frames = [...new Set([playStart + 60, playStart + 300, climaxFrame, climaxFrame + 6, climaxFrame + 12, playStart + 540])];
    const issues = compareVideo(current, old);
    let deterministicFrames = 0;
    for (const frame of frames) {
      const first = path.join(out, `${tag}.frame-${frame}.first.png`);
      const second = path.join(out, `${tag}.frame-${frame}.second.png`);
      renderStill(newBundle, first, ours, frame);
      renderStill(newBundle, second, ours, frame);
      deterministicFrames++;
      if (!fs.readFileSync(first).equals(fs.readFileSync(second))) issues.push(`frame ${frame} differs between repeated renders`);
    }
    if (!metaEqual) issues.push("metadata differs");
    if (!answerEqual) issues.push("answer comment differs");
    results.push({ n, current, legacy: old, deterministicFrames, metaEqual, answerEqual, issues });
    fs.writeFileSync(summary, JSON.stringify(results, null, 2) + "\n");
    console.log(`${issues.length ? "✗" : "✓"} #${n}: ${current.frames}/${old.frames} frames; video ${current.videoSeconds}/${old.videoSeconds}s; audio ${current.audioSeconds}/${old.audioSeconds}s; deterministic stills ${deterministicFrames}/${frames.length}; LUFS ${current.lufs}/${old.lufs}; metadata ${metaEqual ? "equal" : "differs"}; answer ${answerEqual ? "equal" : "differs"}`);
    if (issues.length) console.error(issues.join("; "));
  }
  if (results.some(({ issues }) => issues.length)) process.exitCode = 1;
}

main(reference).catch((error: unknown) => { console.error(error); process.exitCode = 1; });
