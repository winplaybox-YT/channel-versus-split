import { ASK_META, versusSplitAnswerComment, versusSplitForDay, versusSplitVoiceLines } from "@winplaybox/style-kinetic-explainer";
import { SLOTS, START_DATE } from "./schedule";

export const CHANNEL = {
  id: "versus-split",
  name: "Versus Split",
  composition: "VersusSplit",
  startDate: START_DATE,
  slots: SLOTS,
  narrated: true,
  autoPublish: false,
  answerInNextFrom: 1,
} as const;

export interface PostMeta { title: string; description: string; tags: string[]; caption: string; language: string; categoryId: string; madeForKids?: boolean }

export const resolve = (n: number) => ({ ...versusSplitForDay(n), frameFades: true });
export const voice = (n: number) => versusSplitVoiceLines(resolve(n));
export const answer = (n: number) => versusSplitAnswerComment(resolve(n));

export function meta(n: number): PostMeta {
  const d = resolve(n);
  return {
    title: `Versus Split: ${d.fighterA.name} vs ${d.fighterB.name} 💥 #${n} #shorts`,
    description: `${d.fighterA.name} vs ${d.fighterB.name} — ${d.verdictReason}\n${ASK_META.description}\n\nSubscribe @VersusSplitClash\n#versus #anime #battle #shorts`,
    tags: ["versus", "anime", "battle", "dbz", "pokemon", "wwe", "shorts"],
    caption: `#${n} — ${d.fighterA.name} vs ${d.fighterB.name}\n${ASK_META.caption}\n#versus #anime #reels`,
    language: "hi",
    categoryId: "24"
  };
}
