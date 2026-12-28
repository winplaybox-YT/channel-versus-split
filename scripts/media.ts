import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const capture = (command: string, args: string[], cwd?: string) =>
  execFileSync(command, args, { encoding: "utf8", ...(cwd ? { cwd } : {}), maxBuffer: 16 * 1024 * 1024 });

export const run = (command: string, args: string[], cwd?: string) =>
  execFileSync(command, args, { stdio: "inherit", ...(cwd ? { cwd } : {}) });

const report = (file: string, filter: string) => {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-vn", "-af", filter, "-f", "null", "-"], { encoding: "utf8" });
  if (r.error || r.status !== 0) throw new Error(`ffmpeg audio measurement failed for ${file}: ${r.error ?? r.stderr}`);
  return r.stderr;
};

export const seconds = (file: string) => Number(capture("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).trim());
export const meanDb = (file: string) => Number(/mean_volume: (-?[\d.]+) dB/.exec(report(file, "volumedetect"))?.[1] ?? -Infinity);

const loudnorm = "loudnorm=I=-14:TP=-1:LRA=11";
interface Loudness { input_i: string; input_tp: string; input_lra: string; input_thresh: string; target_offset: string }
function measure(file: string): Loudness {
  const raw = /\{\s*"input_i"[\s\S]*?\}/.exec(report(file, `${loudnorm}:print_format=json`))?.[0];
  if (!raw) throw new Error(`Loudness not measured: ${file}`);
  const data = JSON.parse(raw) as Loudness;
  if (![data.input_i, data.input_tp, data.input_lra, data.input_thresh, data.target_offset].every((value) => Number.isFinite(Number(value)))) {
    throw new Error(`Audio is silent or loudness is invalid: ${file}`);
  }
  return data;
}

export const loudness = (file: string) => Number(measure(file).input_i);
export function normalize(file: string): void {
  const m = measure(file);
  const normalized = `${file}.norm.mp4`;
  run("ffmpeg", ["-y", "-v", "error", "-i", file, "-af",
    `${loudnorm}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`,
    "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", normalized]);
  fs.renameSync(normalized, file);
}

export const remotionFlags = () => [
  "--log=error",
  ...(process.env.REMOTION_CHROME ? [`--browser-executable=${process.env.REMOTION_CHROME}`] : []),
];

export const renderArgs = (bundle: string, composition: string, video: string, props: string) => [
  "render", bundle, composition, video, `--props=${props}`, "--crf=23",
  `--concurrency=${process.env.REMOTION_CONCURRENCY || "4"}`, ...remotionFlags(),
];

export const remotion = (cwd = process.cwd()) => path.join(cwd, "node_modules/.bin/remotion");
