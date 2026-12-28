/** Slot maths, copied from Winplaybox/Remotion channels/channels.ts (daily channels only). Post n is fixed forever. */
export const START_DATE = "2099-01-01";
export const SLOTS = ["13:00", "20:00"] as const;

export function startDate(): string {
  if (process.env.START_VERSUS_SPLIT) return process.env.START_VERSUS_SPLIT;
  try {
    const value: unknown = JSON.parse(process.env.REPO_VARS || "{}")?.START_VERSUS_SPLIT;
    if (typeof value === "string" && value) return value;
  } catch { /* use the pinned default */ }
  return START_DATE;
}

const addDays = (date: string, k: number) => new Date(Date.parse(`${date}T00:00:00Z`) + k * 86_400_000).toISOString().slice(0, 10);

/** Today's date in Asia/Kolkata as YYYY-MM-DD. */
export function todayIST(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function dayNumber(date: string): number {
  const start = startDate();
  const d = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1;
  if (!Number.isFinite(d) || d < 1) throw new Error(`${date} is invalid or before startDate ${start}`);
  return d;
}

export function postNumber(date: string, slot: number): number {
  if (!Number.isInteger(slot) || slot < 0 || slot >= SLOTS.length) throw new Error(`slot ${slot} out of range 0..${SLOTS.length - 1}`);
  return (dayNumber(date) - 1) * SLOTS.length + slot + 1;
}

export function dateOfPost(n: number): string {
  return addDays(startDate(), Math.floor((n - 1) / SLOTS.length));
}

export const slotOfPost = (n: number): number => (n - 1) % SLOTS.length;

/** ISO timestamp for a date + "HH:MM" IST slot. */
export function slotTimeISO(date: string, hhmm: string): string {
  return new Date(`${date}T${hhmm}:00+05:30`).toISOString();
}

export interface Slot { n: number; date: string; slot: number; publishAt: string }

/** Slots from leadMinutes to leadMinutes + 60*hours min after `from` (top of the hour). */
export function dueSlots(from: number, hours = 1, leadMinutes = 30): Slot[] {
  const out: Slot[] = [];
  for (const k of [-1, 0, 1]) {
    const date = todayIST(new Date(from + k * 86_400_000));
    if (date < startDate()) continue;
    SLOTS.forEach((hhmm, slot) => {
      const publishAt = slotTimeISO(date, hhmm);
      const t = Date.parse(publishAt);
      if (t < from + leadMinutes * 60_000 || t >= from + (leadMinutes + hours * 60) * 60_000) return;
      const n = postNumber(date, slot);
      out.push({ n, date, slot, publishAt });
    });
  }
  return out;
}
