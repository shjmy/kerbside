"""Synthesises Kerbside's two sounds as BUSY Bar .snd files (raw 16-bit mono PCM, 44100 Hz).

Run: python3 tools/make-sounds.py      writes src/sounds/chime.snd and src/sounds/done.snd

- chime.snd: bin time. A soft falling two-note bell (E5 then C5), like a doorbell heard from the
  next room: noticeable, not alarming, so it can repeat every 30 minutes.
- done.snd: the bins are out. A short rising pair (C5 then G5), a pleased little "ta-da".

Our own synthesis: each note is a struck bar with a few inharmonic overtones that die faster than
the fundamental. No samples from anywhere.
"""

import math
import struct
from pathlib import Path

RATE = 44100
# Partials of a small bell: (ratio to the fundamental, level, decay per second).
PARTIALS = [(1.0, 1.0, 2.2), (2.0, 0.35, 4.0), (2.76, 0.22, 6.0), (5.4, 0.08, 11.0)]


def bell(freq: float, start: float, samples: list[float], level: float) -> None:
    first = int(start * RATE)
    for i in range(first, len(samples)):
        t = (i - first) / RATE
        attack = min(1.0, t / 0.004)
        v = 0.0
        for ratio, lvl, decay in PARTIALS:
            v += lvl * math.exp(-decay * t) * math.sin(2 * math.pi * freq * ratio * t)
        samples[i] += level * attack * v


def render(notes: list[tuple[float, float, float]], seconds: float) -> bytes:
    samples = [0.0] * int(RATE * seconds)
    for freq, start, level in notes:
        bell(freq, start, samples, level)
    fade = int(RATE * 0.15)
    for k in range(fade):
        samples[-1 - k] *= k / fade
    peak = max(abs(x) for x in samples) or 1.0
    scale = 0.6 * 32767 / peak
    return b"".join(struct.pack("<h", int(round(x * scale))) for x in samples)


def main() -> None:
    out = Path(__file__).resolve().parent.parent / "src" / "sounds"
    out.mkdir(parents=True, exist_ok=True)
    e5, c5, g5 = 659.25, 523.25, 783.99
    sounds = {
        "chime": render([(e5, 0.0, 1.0), (c5, 0.45, 1.0)], 1.8),
        "done": render([(c5, 0.0, 0.8), (g5, 0.12, 1.0)], 0.9),
    }
    for name, data in sounds.items():
        (out / f"{name}.snd").write_bytes(data)
        print(f"{name}.snd  {len(data)} bytes")


if __name__ == "__main__":
    main()
