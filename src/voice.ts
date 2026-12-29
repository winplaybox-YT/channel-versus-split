/** Voice gate: every line gets an audible clip, clips never overlap and all fit inside the video. Pure, no private code. */
export interface VoiceLine { file: string; at: number; text: string }
export interface Clip { file: string; at: number; dur: number; meanDb: number }

/** Edge voice from Remotion's BATTLE_HYPE profile. */
export const VOICE = { edge: "hi-IN-MadhurNeural", rate: "+6%" } as const;
export const MIN_SECONDS = 0.3;
export const MIN_MEAN_DB = -35;

/** Port of the live `spaceCues`: a clip that would start before the previous one ends (+ a breath) is moved after it. */
export function spaceCues<T extends { at: number; dur: number }>(cues: T[], gap = 0.15): T[] {
  const out = [...cues].sort((a, b) => a.at - b.at).map((c) => ({ ...c }));
  let end = -Infinity;
  for (const c of out) {
    if (c.at < end + gap) c.at = Math.round((end + gap) * 100) / 100;
    end = c.at + c.dur;
  }
  return out;
}

export const MAX_TEMPO = 1.35;

/** If narration would overrun the video, fit clips into their cue windows before delaying later lines. */
export function tempoToFit(clips: Clip[], videoSeconds: number, tail = 0.1): Map<string, number> {
  const out = new Map<string, number>();
  if (!spaceCues(clips).some((c) => c.at + c.dur > videoSeconds - tail)) return out;
  const ordered = [...clips].sort((a, b) => a.at - b.at);
  ordered.forEach((c, i) => {
    const next = ordered[i + 1];
    const room = (next ? next.at - 0.15 : videoSeconds - tail) - c.at;
    if (room > 0 && c.dur > room) out.set(c.file, Math.min(MAX_TEMPO, Math.ceil((c.dur / room) * 1000) / 1000));
  });
  return out;
}

export function qaVoice(lines: VoiceLine[], clips: Clip[], videoSeconds: number): string[] {
  const out: string[] = [];
  const byFile = new Map(clips.map((c) => [c.file, c]));
  for (const l of lines) {
    const c = byFile.get(l.file);
    if (!c) { out.push(`voice ${l.file}: no clip`); continue; }
    if (!(c.dur >= MIN_SECONDS)) out.push(`voice ${l.file}: ${c.dur.toFixed(2)}s long (min ${MIN_SECONDS}s)`);
    if (!(c.meanDb >= MIN_MEAN_DB)) out.push(`voice ${l.file}: mean ${c.meanDb.toFixed(1)} dB is silent (min ${MIN_MEAN_DB} dB)`);
  }
  for (const c of spaceCues(clips)) {
    if (c.at + c.dur > videoSeconds + 0.05) out.push(`voice ${c.file}: ends at ${(c.at + c.dur).toFixed(2)}s, after the video (${videoSeconds.toFixed(2)}s)`);
  }
  return out;
}

/** Rendered video must carry an AAC track that is not silent. */
export function qaAudio(codecs: string[], meanDb: number | null): string[] {
  if (!codecs.includes("aac")) return [`audio codec ${codecs.join(",") || "none"} (want aac)`];
  return meanDb !== null && meanDb >= MIN_MEAN_DB - 10 ? [] : [`rendered audio is silent (mean ${meanDb ?? "?"} dB)`];
}
