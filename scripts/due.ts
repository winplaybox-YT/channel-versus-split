import { dueSlots } from "../src/schedule";

const mode = process.env.PUBLISH_MODE || "dry";
if (mode !== "dry") throw new Error("Only dry mode is supported");
const args = process.argv.slice(2);
const arg = (k: string) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
const from = arg("from") ? Date.parse(arg("from")!) : Math.floor(Date.now() / 3_600_000) * 3_600_000;
const hours = Number(arg("hours") ?? 1);
if (!Number.isFinite(from) || !Number.isFinite(hours) || hours <= 0) throw new Error("Invalid --from or --hours");
process.stdout.write(JSON.stringify({ include: dueSlots(from, hours) }));
