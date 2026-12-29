import type { PostMeta } from "./channel";

export interface VideoContract {
  codec: string;
  width: number;
  height: number;
  fps: string;
  pixelFormat: string;
  audio: string;
  channels: number;
  sampleRate: string;
}
export interface VideoMetrics {
  contract: VideoContract;
  frames: number;
  videoSeconds: number;
  audioSeconds: number;
  lufs: number;
}

export function metadataBytes(m: PostMeta): string {
  return JSON.stringify({ title: m.title, description: m.description, tags: m.tags, caption: m.caption, madeForKids: m.madeForKids === true });
}

export function frameScores(stats: string): number[] {
  return stats.trim().split("\n").flatMap((line) => {
    const score = /\bAll:([\d.]+)\b/.exec(line)?.[1];
    return score === undefined ? [] : [Number(score)];
  });
}

export function compareVideo(ours: VideoMetrics, legacy: VideoMetrics, scores?: number[]): string[] {
  const problems: string[] = [];
  if (JSON.stringify(ours.contract) !== JSON.stringify(legacy.contract)) problems.push("ffprobe contracts differ");
  const tolerance = 1 / 30 + 1e-6;
  if (Math.abs(ours.frames - legacy.frames) > 1 || !(Math.abs(ours.videoSeconds - legacy.videoSeconds) <= tolerance)) problems.push("video duration differs by more than one frame");
  if (!(Math.abs(ours.audioSeconds - legacy.audioSeconds) <= tolerance)) problems.push("audio duration differs by more than one frame");
  if (scores !== undefined) {
    if (scores.length !== Math.min(ours.frames, legacy.frames) || !scores.length) problems.push("not every overlapping frame was compared");
    if (scores.some((s) => !Number.isFinite(s) || s < 0.98)) problems.push("one or more frames below 0.98 SSIM");
    if (scores.some((s) => s < 0.95)) problems.push("minimum SSIM below 0.95");
  }
  if ([ours.lufs, legacy.lufs].some((value) => !(Math.abs(value + 14) <= 1))) problems.push("loudness outside −14 ±1 LUFS");
  return problems;
}
