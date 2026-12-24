"""The calls of the Zerg: a source of pressure (folds that flap unevenly, breath, clicks) in a throat whose shape moves.

    python creatures.py [folder for WAV copies]
"""
import sys
import zlib
from dataclasses import dataclass

import numpy as np
from scipy.io import wavfile

from dsp import *  # noqa: F403
from dsp import drive, high, low, moving, seed, uniform
from effects import gasp, sizzle, splat


@dataclass
class Body:
    pitch: float           # middle of the voice in hertz
    size: float            # length of the throat, 1 is about a person
    rough: float           # 0 clean tone, 1 torn
    breath: float          # share of hiss
    pace: float = 1.0      # above 1 is quicker
    clicks: float = 0.0    # chitin and mandibles
    wet: float = 0.0       # spit and bubbles
    buzz: float = 0.0      # wings
    double: float = 0.0    # second voice a fifth or so below
    calls: tuple = ('ready', 'select', 'move', 'attack', 'annoyed', 'hurt', 'death')


CREATURES = {
    10: ('drone', Body(230, 0.8, 0.45, 0.35, 1.1, 0.5, 0.35, calls=('ready', 'select', 'move', 'attack', 'work', 'build', 'annoyed', 'hurt', 'death'))),
    11: ('zergling', Body(330, 0.62, 0.7, 0.45, 1.45, 0.45)),
    12: ('baneling', Body(150, 0.95, 0.5, 0.3, 1.05, 0.1, 1.0)),
    13: ('hydralisk', Body(140, 1.15, 0.75, 0.9, 0.95, 0.3, 0.1)),
    14: ('roach', Body(105, 1.35, 0.85, 0.5, 0.95, 0.35, 0.45)),
    15: ('mutalisk', Body(420, 0.85, 0.5, 0.45, 1.0, 0.0, 0.0, 0.5)),
    16: ('queen', Body(260, 1.05, 0.45, 0.6, 0.85, 0.5, 0.15, double=0.8, calls=('ready', 'select', 'move', 'attack', 'ability', 'annoyed', 'hurt', 'death'))),
    17: ('overlord', Body(62, 2.3, 0.3, 0.35, 0.55, 0.0, 0.35, double=0.5)),
    24: ('ravager', Body(88, 1.5, 0.9, 0.45, 0.85, 0.2, 0.7, calls=('ready', 'select', 'move', 'attack', 'ability', 'annoyed', 'hurt', 'death'))),
    25: ('lurker', Body(78, 1.6, 0.8, 0.95, 0.8, 0.8, 0.0, calls=('ready', 'select', 'move', 'attack', 'ability', 'annoyed', 'hurt', 'death'))),
    26: ('infestor', Body(96, 1.5, 0.4, 0.5, 0.7, 0.1, 1.2, double=0.6, calls=('ready', 'select', 'move', 'attack', 'ability', 'annoyed', 'hurt', 'death'))),
    27: ('ultralisk', Body(48, 2.6, 0.9, 0.35, 0.65, 0.0, 0.2, double=0.7)),
    28: ('corruptor', Body(120, 1.5, 0.5, 0.4, 0.8, 0.0, 0.8, 0.35)),
    29: ('viper', Body(300, 1.2, 0.45, 1.0, 0.8, 0.25, 0.1, 0.25, calls=('ready', 'select', 'move', 'attack', 'ability', 'annoyed', 'hurt', 'death'))),
    33: ('overseer', Body(84, 1.9, 0.3, 0.3, 0.7, 0.3, 0.3, double=0.4)),
    34: ('broodlord', Body(58, 2.2, 0.6, 0.4, 0.65, 0.2, 0.4, 0.4, 0.7)),
    35: ('swarmhost', Body(92, 1.7, 0.6, 0.5, 0.75, 0.6, 0.7, calls=('ready', 'select', 'move', 'attack', 'ability', 'annoyed', 'hurt', 'death'))),
    37: ('locust', Body(390, 0.7, 0.6, 0.5, 1.3, 0.6, 0.0, 0.8, calls=('attack', 'death'))),
    38: ('broodling', Body(520, 0.5, 0.65, 0.4, 1.6, 0.5, calls=('attack', 'death'))),
}

# Each call is a few syllables: (length in seconds, pitch from, pitch at the top, pitch to, effort, pause after it)
CALLS = {
    'ready': [[(0.3, 0.8, 1.2, 1.0, 0.7, 0.04), (0.5, 1.0, 1.5, 0.8, 0.9, 0)], [(0.65, 0.7, 1.35, 0.95, 0.85, 0)]],
    'select': [[(0.32, 0.85, 1.0, 1.25, 0.5, 0)], [(0.16, 1.0, 1.15, 0.95, 0.45, 0.05), (0.24, 0.95, 1.2, 1.3, 0.5, 0)], [(0.42, 1.1, 0.95, 0.85, 0.5, 0)], [(0.12, 1.1, 1.2, 1.1, 0.4, 0.05), (0.12, 1.0, 1.1, 1.0, 0.4, 0.05), (0.2, 0.9, 1.1, 1.2, 0.5, 0)]],
    'move': [[(0.18, 1.05, 1.2, 0.95, 0.6, 0.04), (0.22, 0.95, 1.05, 0.75, 0.6, 0)], [(0.36, 1.2, 1.1, 0.75, 0.6, 0)], [(0.26, 0.9, 1.3, 0.9, 0.65, 0)], [(0.14, 0.85, 1.0, 0.9, 0.5, 0.03), (0.3, 1.0, 1.25, 0.8, 0.65, 0)]],
    'attack': [[(0.62, 1.0, 1.9, 1.1, 1.0, 0)], [(0.2, 1.2, 1.7, 1.4, 0.95, 0.03), (0.5, 1.3, 1.9, 0.9, 1.0, 0)], [(0.45, 1.5, 1.75, 0.95, 1.0, 0)]],
    'ability': [[(0.8, 0.7, 1.1, 1.7, 0.9, 0)], [(0.35, 1.4, 1.2, 0.8, 0.8, 0.05), (0.45, 0.8, 1.2, 1.4, 0.85, 0)]],
    'work': [[(0.14, 1.0, 1.15, 1.05, 0.45, 0.04), (0.14, 1.15, 1.25, 1.1, 0.45, 0)], [(0.28, 0.9, 1.1, 0.85, 0.45, 0)]],
    'build': [[(0.7, 1.1, 1.25, 0.55, 0.7, 0)], [(0.3, 0.9, 1.2, 1.0, 0.6, 0.05), (0.45, 1.0, 0.85, 0.6, 0.65, 0)]],
    'annoyed': [[(0.12, 1.2, 1.4, 1.2, 0.7, 0.05), (0.12, 1.25, 1.45, 1.25, 0.75, 0.05), (0.12, 1.3, 1.5, 1.3, 0.8, 0.05), (0.5, 1.4, 1.8, 0.7, 0.95, 0)], [(0.8, 0.6, 0.75, 1.25, 0.8, 0.1), (0.25, 1.5, 1.6, 1.0, 0.95, 0)]],
    'hurt': [[(0.26, 1.7, 1.95, 1.1, 0.95, 0)], [(0.12, 1.6, 1.8, 1.5, 0.9, 0.03), (0.22, 1.5, 1.7, 0.95, 0.9, 0)]],
    'death': [[(0.95, 1.8, 2.0, 0.45, 1.0, 0)], [(0.25, 1.7, 1.9, 1.3, 1.0, 0.04), (0.75, 1.4, 1.3, 0.4, 0.9, 0)]],
}
LEVELS = {'attack': -16, 'death': -16, 'hurt': -17, 'work': -23, 'select': -20, 'move': -20}


def throat(x, size, start, peak, end):
    """Three resonances that widen and rise as the mouth opens."""
    def gain(m, f):
        opened = np.interp(m, [0, 0.35, 1], [start, peak, end])
        total = 0.03
        for f1, travel, width, strength in ((420, 480, 0.24, 1.0), (1250, 650, 0.17, 0.75), (2700, 500, 0.16, 0.5), (4300, 300, 0.2, 0.22)):
            total = total + strength * np.exp(-0.5 * (np.log(np.maximum(f, 20) / ((f1 + travel * opened) / size ** 0.75)) / width) ** 2)
        return total
    return moving(x, gain)


def syllable(body, seconds, a, b, c, effort):
    n = samples(seconds)
    drift = 1 + 0.035 * low(noise(seconds), 9) * 12 + 0.05 * body.rough * effort * low(noise(seconds), 70) * 5
    f = body.pitch * curve(seconds, [(0, a), (0.4, b), (1, c)], 0) * drift
    # Folds: a buzz whose every other beat is weaker, tearing as effort grows
    folds = tone(seconds, f, 'saw') + 0.4 * tone(seconds, f * 2.01, 'saw')
    torn = body.rough * (0.35 + 0.65 * effort)
    folds *= 1 - 0.45 * torn + 0.45 * torn * tone(seconds, f / 2, 'square')
    folds *= 1 + torn * 6 * low(noise(seconds), 95)
    if body.double:
        folds += body.double * tone(seconds, f * 0.667, 'saw') * (0.7 + 0.3 * tone(seconds, 13))
    # Every flap lets out a puff, so the hiss pulses with the voice; hissing creatures leak in between as well
    puff = np.maximum(0, tone(seconds, f, 'triangle')) ** 2
    air = noise(seconds) * (body.breath * 0.35 + (1 - 0.6 * body.breath) * puff)
    voice = (1 - 0.55 * body.breath) * folds + (0.25 + 0.75 * body.breath) * 1.1 * air
    # The slow rattle of a growl: quick in small throats, separate knocks in the largest ones
    beat = 0.5 + 0.5 * tone(seconds, (13 + body.pitch / 14) * curve(seconds, [(0, 0.8), (0.4, 1.25), (1, 0.7)]) * (1 + 0.25 * low(noise(seconds), 6) * 20))
    voice = voice * (1 - 0.8 * torn * beat ** 2)
    shape = curve(seconds, [(0, 0), (min(0.25, 0.03 / seconds), 0.8), (0.4, 1), (0.8, 0.75), (1, 0)], 1.2)
    out = throat(voice, body.size, 0.05, effort * 1.3, 0.1)[:n]
    out = low(drive(out * 2.2, 1 + 1.6 * effort * body.rough), 9000 / body.size ** 0.6) * shape
    if body.breath > 0.6:
        out = out + 0.16 * body.breath * band(noise(seconds), 3600, 8500) * shape * curve(seconds, [(0, 0.3), (0.6, 1), (1, 0.6)])
    if body.clicks:
        ticks = np.zeros(n)
        step = 0.028 / body.pace
        for k in range(int(seconds / step)):
            i = int((k + uniform(-0.2, 0.2)) * step * RATE)
            if 0 <= i < n and uniform(0, 1) < 0.8:
                m = min(n - i, samples(0.012))
                ticks[i:i + m] += uniform(0.3, 1) * np.sin(2 * np.pi * uniform(1500, 2600) / body.size ** 0.5 * np.arange(m) / RATE) * 0.5 ** (np.arange(m) / RATE / 0.0018)
        out = out + 0.6 * body.clicks * ticks
    if body.wet:
        out = out + 0.4 * body.wet * bubbles(seconds, int(24 * seconds + 3), 220 / body.size, 1500 / body.size, 1.7, 0.02)
    if body.buzz:
        beat = 0.5 + 0.5 * tone(seconds, 31)
        out = out + 0.22 * body.buzz * band(tone(seconds, 165 / body.size, 'saw') * beat, 150, 2600) * curve(seconds, [(0, 0), (0.2, 1), (1, 0)])
    return out


def call(body, name, take):
    parts, at = [], 0.0
    for seconds, a, b, c, effort, pause in CALLS[name][take]:
        length = seconds / body.pace * uniform(0.92, 1.08)
        parts.append((at, 0.55 + 0.45 * effort, syllable(body, length, a, b, c, effort)))
        at += length * 0.94 + pause / body.pace
    if name == 'death':
        parts += [(at * 0.45, 0.7, splat(0.35, body.size, 12)), (at * 0.5, 0.5, bubbles(0.5, 16, 180 / body.size, 900 / body.size, 0.7, 0.04))]
        if body.wet >= 1:
            parts.append((at * 0.5, 0.25, sizzle(0.8, 0.2)))
    if body.size > 1.8:
        parts.append((0, 0.5, gasp(at, body.pitch * 0.5)))
    far = min(1.0, body.size / 2.4)
    return echo_room(mix(*parts), 0.35 + 0.5 * far, 0.04 + 0.12 * far, 2600, 0.08 + 0.2 * far)


def main():
    manifest = {}
    for unit, (name, body) in CREATURES.items():
        clips = {}
        for kind in body.calls:
            for take in range(len(CALLS[kind])):
                seed(zlib.crc32(f'{name}-{kind}-{take}'.encode()))
                clips[f'{kind}.{take}'] = finish(call(body, kind, take), LEVELS.get(kind, -18))
        if len(sys.argv) > 1:
            for clip, x in clips.items():
                wavfile.write(f'{sys.argv[1]}/{name}-{clip}.wav', RATE, (x * 32767).astype(np.int16))
        manifest[str(unit)] = {'file': f'voice/{name}.mp3', 'clips': write_sprite(clips, ROOT / f'public/audio/voice/{name}.mp3', '64k', 32000)}
        print(name, len(clips), flush=True)
    save_manifest('creatures', manifest)


if __name__ == '__main__':
    main()
