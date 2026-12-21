#!/usr/bin/env python3
"""Voice-over with Kokoro (kokoro-onnx; model files from github.com/thewh1teagle/kokoro-onnx releases, model-files-v1.0).

  python3 demo/tts.py <narration.json> <modelDir> <outDir> [voice=af_heart] [speed=1.05] [scene ...]
"""
import json, os, sys
import soundfile as sf
from kokoro_onnx import Kokoro

narr, models, out = sys.argv[1:4]
voice = sys.argv[4] if len(sys.argv) > 4 else "af_heart"
speed = float(sys.argv[5]) if len(sys.argv) > 5 else 1.05
only = set(sys.argv[6:])
k = Kokoro(f"{models}/kokoro-v1.0.int8.onnx", f"{models}/voices-v1.0.bin")
os.makedirs(out, exist_ok=True)
for name, text in json.load(open(narr)):
    if only and name not in only:
        continue
    s, sr = k.create(text, voice=voice, speed=speed, lang="en-us")
    sf.write(f"{out}/{name}.wav", s, sr)
    print(f"{name:6s} {len(s) / sr:5.2f}s")
