import fs from "node:fs";
import path from "node:path";
import { versusSplitDuration } from "@winplaybox/style-kinetic-explainer";
import { answer, CHANNEL, meta, resolve, voice } from "../src/channel";
import { postNumber, SLOTS, startDate, todayIST } from "../src/schedule";
import { comparePost, dayResult, mergeDay, streak, SHADOW_DAYS, type DayResult, type PostCheck } from "../src/shadow";
import { capture, remotion, remotionFlags, run } from "./media";

const args = process.argv.slice(2);
const arg = (k: string) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
const today = todayIST();
const date = arg("date") ?? today;
if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) throw new Error("Shadow date must be today or earlier in IST");
if (date < startDate()) {
  console.log(`[shadow] ${date} is before channel start ${startDate()}; this does not count toward the streak`);
  process.exit(0);
}
if ((process.env.PUBLISH_MODE || "dry") !== "dry") throw new Error("Only dry mode is supported");
const env = (key: string) => process.env[key] || (() => { throw new Error(`${key} is not set`); })();
const live = path.resolve(env("LIVE_REPO_DIR"));
const liveSha = capture("git", ["-C", live, "rev-parse", "HEAD"]).trim();
if (liveSha !== (require("../versions.json") as Record<string, string>)["remotion-live"]) throw new Error("Shadow reference does not match the pinned Remotion SHA");
const out = path.resolve("output/shadow");
fs.mkdirSync(out, { recursive: true });
const tsx = path.resolve("node_modules/.bin/tsx");

function check(n: number, slot: number): PostCheck {
  try {
    const props = resolve(n);
    const ours = { meta: meta(n), answer: answer(n), props, voice: voice(n) };
    const legacy = JSON.parse(capture(tsx, [path.resolve("scripts/read-legacy.ts"), String(n)], live));
    run(tsx, ["scripts/post.ts", "--n", String(n)]);
    const propsFile = path.join(out, `props-${n}.json`);
    fs.writeFileSync(propsFile, JSON.stringify(props));
    const legacyProps = path.join(out, `legacy-props-${n}.json`);
    fs.writeFileSync(legacyProps, JSON.stringify(legacy.props));
    const total = versusSplitDuration(props);
    const ssim = [30, Math.floor(total / 2), total - 15].map((frame) => {
      const a = path.join(out, `${n}-f${frame}-ours.png`);
      const b = path.join(out, `${n}-f${frame}-legacy.png`);
      for (const [cwd, bundle, file, png] of [[process.cwd(), env("OUR_BUNDLE"), propsFile, a], [live, env("LIVE_BUNDLE"), legacyProps, b]] as const) {
        run(remotion(cwd), ["still", bundle, CHANNEL.composition, png, `--props=${file}`, `--frame=${frame}`, ...remotionFlags()], cwd);
      }
      const stats = capture("ffmpeg", ["-v", "error", "-i", a, "-i", b, "-lavfi", "ssim=stats_file=-", "-f", "null", "-"]);
      return Number(/All:([\d.]+)/.exec(stats)?.[1] ?? 0);
    });
    return comparePost(n, slot, ours, { meta: legacy.meta, answer: legacy.answer, props: legacy.props, voice: legacy.voice }, ssim);
  } catch (error) {
    return { n, slot, differs: [String(error).split("\n")[0]!], ssim: [], pass: false };
  }
}

const day = dayResult(date, today, liveSha, SLOTS.map((_, slot) => check(postNumber(date, slot), slot)));
fs.writeFileSync(path.join(out, "day.json"), JSON.stringify(day, null, 2));
const historyFile = arg("history");
const previous: Record<string, DayResult> = historyFile && fs.existsSync(historyFile) ? JSON.parse(fs.readFileSync(historyFile, "utf8")) : {};
const history = mergeDay(previous, day);
if (historyFile) fs.writeFileSync(historyFile, JSON.stringify(history, null, 2));
const lines = [
  `${day.pass ? "✓" : "✗"} shadow ${date} vs Winplaybox/Remotion@${liveSha.slice(0, 7)}: streak ${streak(history, date)}/${SHADOW_DAYS}`,
  ...day.posts.map((p) => `  #${p.n}: SSIM ${p.ssim.join("/")}${p.differs.length ? `; differs: ${p.differs.join(", ")}` : ""}`),
];
console.log(lines.join("\n"));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n`);
if (!day.pass) process.exitCode = 1;
