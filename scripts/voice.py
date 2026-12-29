"""
Makes the voice clips for one post with Edge TTS: python scripts/voice.py --spec output/post-070.voice.json --out public/audio/post-070
Each line ([{file, text}]) becomes a 48 kHz mono WAV, silence-trimmed and loudness-normalised (-16 LUFS), like the live
narrate.py. Edge drops connections now and then (close code 1006), so each line is retried with backoff.
Exits 1 if any line has no clip: the caller then fails the post instead of rendering a silent video.
"""
import argparse, json, math, os, re, shutil, subprocess, sys, tempfile, time

p = argparse.ArgumentParser()
p.add_argument("--spec", required=True)
p.add_argument("--out", required=True)
p.add_argument("--voice", default="hi-IN-MadhurNeural")
p.add_argument("--rate", default="+6%")
p.add_argument("--min-mean-db", type=float, default=-35)
p.add_argument("--tries", type=int, default=5)
a = p.parse_args()
ffmpeg = shutil.which("ffmpeg") or sys.exit("ffmpeg not found on PATH")
TRIM = "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse"

def audible(file):
    if not os.path.isfile(file) or os.path.getsize(file) <= 1000:
        return False
    probe = subprocess.run([ffmpeg, "-hide_banner", "-nostats", "-i", file, "-af", "volumedetect", "-f", "null", "-"],
                           capture_output=True, timeout=60)
    mean = re.search(rb"mean_volume: (-?[\d.]+) dB", probe.stderr)
    return probe.returncode == 0 and mean is not None and float(mean[1]) >= a.min_mean_db

def normalize(mp3, wav):
    cmd = [ffmpeg, "-y", "-hide_banner", "-nostats", "-i", mp3, "-af"]
    output = ["-ar", "48000", "-ac", "1", wav]
    report = subprocess.run(cmd + [f"{TRIM},loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json"] + output,
                            check=True, capture_output=True, timeout=60)
    if audible(wav):
        return True
    match = re.search(rb'\{\s*"input_i"[^}]+\}', report.stderr)
    if match:
        stats = json.loads(match[0])
        lufs, peak = float(stats["input_i"]), float(stats["input_tp"])
        if math.isfinite(lufs) and math.isfinite(peak):
            gain = min(-16 - lufs, -1.5 - peak)
            subprocess.run(cmd + [f"{TRIM},volume={gain:.3f}dB"] + output, check=True, capture_output=True, timeout=60)
            return audible(wav)
    return False

os.makedirs(a.out, exist_ok=True)
failed = []
for line in json.load(open(a.spec, encoding="utf-8")):
    dest = os.path.join(a.out, line["file"])
    if audible(dest):
        continue
    for i in range(a.tries):
        with tempfile.TemporaryDirectory() as tmp:
            mp3 = os.path.join(tmp, "v.mp3")
            wav = os.path.join(tmp, "v.wav")
            try:
                subprocess.run([sys.executable, "-m", "edge_tts", "--voice", a.voice, f"--rate={a.rate}", "--text", line["text"], "--write-media", mp3],
                               check=True, capture_output=True, timeout=60)
                if not normalize(mp3, wav):
                    print(f"[voice] {line['file']} try {i + 1}/{a.tries} failed: clip is below {a.min_mean_db:g} dB")
                    time.sleep(min(30, 2 ** (i + 1)))
                    continue
                shutil.copyfile(wav, dest)
                print(f"[voice] {line['file']} ok")
                break
            except (subprocess.CalledProcessError, subprocess.TimeoutExpired) as e:
                err = (getattr(e, "stderr", b"") or b"").decode(errors="replace").strip().splitlines()[-1:] or [type(e).__name__]
                print(f"[voice] {line['file']} try {i + 1}/{a.tries} failed: {err[0][:160]}")
                time.sleep(min(30, 2 ** (i + 1)))
    else:
        failed.append(line["file"])
if failed:
    sys.exit(f"[voice] no clip for: {', '.join(failed)}")
