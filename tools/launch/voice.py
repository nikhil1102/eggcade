"""Voiceover for the launch film, made with Kokoro (open-source, Apache-2.0, runs locally).

  python tools/launch/voice.py    -> out/vo/NN.wav and out/vo/lines.json (read by audio.py)

Needs `pip install kokoro-onnx soundfile` (Python 3.10-3.12) and the two model files in out/tts/:
  https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
  https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
"""
import json
from pathlib import Path
import soundfile as sf
from kokoro_onnx import Kokoro

OUT = Path(__file__).resolve().parent / "out"
VOICE, SPEED = "af_heart", 1.05
# (start time in the film, line). Scenes: TV on 2 s, friends join 4.5-7.5 s, a game every 2 s from 10 s
# (rumble, tennis, chef, butter, pepper, crumbs), podium 22 s, end card 26 s.
LINES = [(0.25, "Friends over? Put it on the big screen."),
         (4.4, "Everyone scans the code. No app. No sign-up."),
         (7.9, "Your phone is the controller."),
         (10.25, "Tilt to roll."),
         (12.25, "Swing to hit."),
         (14.25, "Freeze when the chef looks!"),
         (17.4, "Eight party games. One TV."),
         (22.4, "Winner gets the bragging rights... until the rematch."),
         (26.6, "Eggcade. Turn any TV into a party arcade.")]

k = Kokoro(str(OUT / "tts" / "kokoro-v1.0.onnx"), str(OUT / "tts" / "voices-v1.0.bin"))
d = OUT / "vo"; d.mkdir(parents=True, exist_ok=True)
rows = []
for i, (t0, text) in enumerate(LINES):
    a, sr = k.create(text, voice=VOICE, speed=SPEED, lang="en-us")
    sf.write(d / f"{i:02d}.wav", a, sr)
    rows.append({"t": t0, "file": f"{i:02d}.wav", "text": text, "dur": round(len(a) / sr, 2)})
    print(f"{t0:5.2f}-{t0 + len(a) / sr:5.2f}  {text}")
(d / "lines.json").write_text(json.dumps(rows, indent=1))
