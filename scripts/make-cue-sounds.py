#!/usr/bin/env python3
"""Makes the interval cue sounds (IT P3.5, design Q3 (a)): generated tones, no recordings.

  tick.mp3  1 kHz for 80 ms                    (3, 2, 1 lead-in)
  go.mp3    rising 880 -> 1320 Hz over 300 ms  (work starts)
  rest.mp3  falling 660 -> 440 Hz over 400 ms  (rest starts)

Run from the repo root with the MP3 encoder in a throwaway virtualenv:

  python3 -m venv /tmp/cue-venv && /tmp/cue-venv/bin/pip install lameenc
  /tmp/cue-venv/bin/python scripts/make-cue-sounds.py

Mono, 44.1 kHz, 64 kbit/s, with a 5 ms fade in and out so the tones don't click.
"""
import math
import pathlib

import lameenc

RATE = 44100
OUT = pathlib.Path(__file__).resolve().parent.parent / "src" / "assets" / "sounds"
CUES = {
    "tick": (1000, 1000, 0.080),
    "go": (880, 1320, 0.300),
    "rest": (660, 440, 0.400),
}
FADE_S = 0.005
LEVEL = 0.8


def tone(f_start, f_end, seconds):
    n = int(RATE * seconds)
    fade = int(RATE * FADE_S)
    phase = 0.0
    out = bytearray()
    for i in range(n):
        freq = f_start + (f_end - f_start) * i / n  # linear sweep
        phase += 2 * math.pi * freq / RATE
        gain = min(1.0, i / fade, (n - 1 - i) / fade)
        sample = int(32767 * LEVEL * gain * math.sin(phase))
        out += sample.to_bytes(2, "little", signed=True)
    return bytes(out)


def main():
    for name, (f0, f1, seconds) in CUES.items():
        enc = lameenc.Encoder()
        enc.set_bit_rate(64)
        enc.set_in_sample_rate(RATE)
        enc.set_channels(1)
        enc.set_quality(2)
        mp3 = enc.encode(tone(f0, f1, seconds)) + enc.flush()
        (OUT / f"{name}.mp3").write_bytes(mp3)
        print(f"{name}.mp3: {len(mp3)} bytes")


if __name__ == "__main__":
    main()
