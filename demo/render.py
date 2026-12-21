#!/usr/bin/env python3
"""Cuts the recorded scenes (demo/record.mjs) and the voice-over (demo/tts.py) into the final 1080p film.

  python3 demo/render.py <voDir> <recordOutDir> <narration.json> <out.mp4>

Each scene lasts LEAD + its voice-over + TAIL. A segment that ran longer than that while recording
is sped up to fit; nothing is ever slowed down. Subtitles are timed to the pauses in the voice-over.
"""
import json, os, re, subprocess, sys, tempfile

VO, REC, NARR, DST = sys.argv[1:5]
LEAD, TAIL, OUTRO_HOLD, FPS = 0.35, 0.6, 1.6, 30
FONTS = os.path.abspath("web/node_modules/geist/dist/fonts/geist-sans")
TMP = tempfile.mkdtemp(prefix="potluck-render-")


def run(*a):
    subprocess.run(a, check=True)


def probe(f):
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]))


segs = json.load(open(f"{REC}/segments.json"))
narr = dict(json.load(open(NARR)))
vo = {s: probe(f"{VO}/{s}.wav") for s in narr}

# ---- timeline: scene length is set by its voice-over; a scene's segments share it by recorded length
target = {}
for scene in dict.fromkeys(s["scene"] for s in segs):
    total = vo[scene] + LEAD + TAIL + (OUTRO_HOLD if scene == "outro" else 0)
    parts = [s for s in segs if s["scene"] == scene]
    rec = sum(s["dur"] for s in parts)
    for s in parts:
        target[s["name"]] = total * s["dur"] / rec
# fades: dip to black between scenes; hard cuts where the same page carries on (bring -> cook -> claim)
FADE_IN = {"intro": 0.6, "home": 0.25, "open": 0.25, "bring": 0.25, "proof_a": 0.25, "proof_b": 0.2, "outro": 0.3}
FADE_OUT = {"intro": 0.3, "home": 0.2, "open": 0.2, "claim": 0.2, "proof_a": 0.2, "proof_b": 0.25, "outro": 1.2}

starts, t = {}, 0.0
for s in segs:
    starts[s["name"]] = t
    t += target[s["name"]]
TOTAL = t
scene_start = {}
for s in segs:
    scene_start.setdefault(s["scene"], starts[s["name"]])

# ---- video, one clip per segment
clips = []
for s in segs:
    n, d = s["name"], target[s["name"]]
    meta = json.load(open(f"{REC}/{n}/frames.json"))
    fr = meta["frames"]
    lst = os.path.join(TMP, f"{n}.txt")
    with open(lst, "w") as f:
        f.write("ffconcat version 1.0\n")
        for i, x in enumerate(fr):
            nxt = fr[i + 1]["t"] if i + 1 < len(fr) else meta["t1"]
            f.write(f"file '{os.path.abspath(f'{REC}/{n}/' + x['f'])}'\nduration {max(nxt - x['t'], 0.001):.4f}\n")
        f.write(f"file '{os.path.abspath(f'{REC}/{n}/' + fr[-1]['f'])}'\n")
    speed = max(1.0, s["dur"] / d)
    vf = [f"setpts=(PTS-STARTPTS)/{speed:.5f}", f"fps={FPS}", "scale=1920:1080:flags=lanczos", "format=yuv420p",
          "tpad=stop_mode=clone:stop_duration=3", f"trim=duration={d:.4f}", "setpts=PTS-STARTPTS"]
    if n in FADE_IN:
        vf.append(f"fade=t=in:st=0:d={FADE_IN[n]}")
    if n in FADE_OUT:
        vf.append(f"fade=t=out:st={d - FADE_OUT[n]:.4f}:d={FADE_OUT[n]}")
    out = os.path.join(TMP, f"{n}.mp4")
    run("ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-vf", ",".join(vf),
        "-c:v", "libx264", "-preset", "medium", "-crf", "14", "-r", str(FPS), out)
    clips.append(out)
    print(f"{n:8s} {s['dur']:6.2f}s -> {d:6.2f}s  x{speed:.2f}")
with open(os.path.join(TMP, "clips.txt"), "w") as f:
    f.writelines(f"file '{c}'\n" for c in clips)

# ---- subtitles, timed to the pauses the voice makes
def pauses(wav):
    err = subprocess.run(["ffmpeg", "-hide_banner", "-i", wav, "-af", "silencedetect=noise=-40dB:d=0.12", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", err)]
    durs = [float(x) for x in re.findall(r"silence_duration: ([\d.]+)", err)]
    return [e - d / 2 for e, d in zip(ends, durs)]


def chunks(text, limit=58):
    out = []
    for sent in re.split(r"(?<=[.!?])\s+", text.strip()):
        parts = re.split(r"(?<=[,:])\s+", sent)
        cur = ""
        for p in parts:
            if cur and len(cur) + 1 + len(p) > limit:
                out.append(cur); cur = p
            else:
                cur = f"{cur} {p}".strip()
        out.append(cur)
    # split any chunk still too long at the middle space
    res = []
    for c in out:
        while len(c) > limit + 12:
            mid = c.rfind(" ", 0, len(c) // 2 + 8)
            res.append(c[:mid]); c = c[mid + 1:]
        res.append(c)
    return res


def ts(x):
    x = max(0, x)
    return f"{int(x // 3600)}:{int(x % 3600 // 60):02d}:{x % 60:05.2f}"


events = []
for scene, text in narr.items():
    cs, d = chunks(text), vo[scene]
    ps = pauses(f"{VO}/{scene}.wav")
    total = sum(len(c) for c in cs)
    bounds, acc = [0.0], 0
    for c in cs[:-1]:
        acc += len(c)
        guess = d * acc / total
        near = min(ps, key=lambda p: abs(p - guess), default=guess)
        bounds.append(near if abs(near - guess) < 0.9 and near > bounds[-1] + 0.6 else guess)
    bounds.append(d + 0.25)
    t0 = scene_start[scene] + LEAD
    for i, c in enumerate(cs):
        events.append(("Sub", t0 + bounds[i], t0 + bounds[i + 1] - 0.03, c))

CHIP = {"live": r"{\c&H97DC3D&}●{\c&HFFFFFF&}  LIVE  ·  ELYSIUM MAINNET",
        "fork": r"{\c&H51C4F5&}●{\c&HFFFFFF&}  LOCAL FORK OF ELYSIUM MAINNET  ·  REAL CONTRACTS"}
for s in segs:
    if s["kind"] in CHIP:
        a = starts[s["name"]] + (0.25 if s["name"] in FADE_IN else 0)
        b = starts[s["name"]] + target[s["name"]] - (0.2 if s["name"] in FADE_OUT else 0)
        events.append(("Chip", a, b, CHIP[s["kind"]]))
# merge chip events that touch (bring -> cook -> claim) so the chip doesn't blink
events.sort(key=lambda e: (e[0], e[1]))
merged = []
for e in events:
    if merged and e[0] == "Chip" == merged[-1][0] and e[3] == merged[-1][3] and e[1] - merged[-1][2] < 0.05:
        merged[-1] = (e[0], merged[-1][1], e[2], e[3])
    else:
        merged.append(e)

ass = os.path.join(TMP, "subs.ass")
with open(ass, "w") as f:
    f.write("""[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Sub,Geist Medium,44,&H00FFFFFF,&H00FFFFFF,&H101E1916,&H00000000,0,0,0,0,100,100,0,0,3,16,0,2,420,420,58,1
Style: Chip,Geist SemiBold,24,&H00FFFFFF,&H00FFFFFF,&H101E1916,&H00000000,0,0,0,0,100,100,1.5,0,3,12,0,1,52,52,64,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
""")
    for st, a, b, txt in merged:
        f.write(f"Dialogue: 0,{ts(a)},{ts(b)},{st},,0,0,0,,{txt}\n")

# ---- audio: each voice clip starts LEAD into its scene, over a quiet pad that ducks under the voice
mix_in, filt = [], []
for i, scene in enumerate(narr):
    mix_in += ["-i", f"{VO}/{scene}.wav"]
    ms = int(round((scene_start[scene] + LEAD) * 1000))
    filt.append(f"[{i}:a]aresample=48000,pan=stereo|c0=c0|c1=c0,adelay={ms}|{ms}[v{i}]")
N = len(narr)
filt.append("".join(f"[v{i}]" for i in range(N)) + f"amix=inputs={N}:normalize=0,apad,atrim=0:{TOTAL:.3f}[vo]")
# pad: Fmaj7 <-> Am7, slow crossfade every 8 s, detuned pairs, low-passed
A = "(0.5+0.5*cos(2*PI*t/16))"
B = "(0.5-0.5*cos(2*PI*t/16))"
def chord(fs):
    return "+".join(f"sin(2*PI*{f}*t)+sin(2*PI*{f * 1.004:.3f}*t)" for f in fs)
expr = f"0.05*({A}*({chord([87.31, 130.81, 164.81, 220.0])})+{B}*({chord([110.0, 164.81, 196.0, 261.63])}))"
filt.append(f"aevalsrc='{expr}|{expr}':s=48000:d={TOTAL:.3f},lowpass=f=900,aecho=0.8:0.7:120|260:0.35|0.25,"
            f"afade=t=in:d=2.5,afade=t=out:st={TOTAL - 3:.3f}:d=3,volume=0.32[pad]")
filt.append("[vo]asplit[vo1][vo2]")
filt.append("[pad][vo2]sidechaincompress=threshold=0.02:ratio=6:attack=40:release=600[duck]")
filt.append("[vo1][duck]amix=inputs=2:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[a]")
audio = os.path.join(TMP, "mix.wav")
run("ffmpeg", "-v", "error", "-y", *mix_in, "-filter_complex", ";".join(filt), "-map", "[a]", "-t", f"{TOTAL:.3f}", audio)

# ---- final
run("ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", os.path.join(TMP, "clips.txt"), "-i", audio,
    "-vf", f"ass={ass}:fontsdir={FONTS}", "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-profile:v", "high",
    "-pix_fmt", "yuv420p", "-r", str(FPS), "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", DST)
print(f"total {TOTAL:.2f}s -> {DST}  ({os.path.getsize(DST) / 1e6:.1f} MB)   work dir {TMP}")
