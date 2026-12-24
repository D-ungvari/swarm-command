"""Turn the raw recordings of speak.py into the game's voice files: pitch, radio, cockpit, hall and hive.

    python voices.py <folder with the raw recordings> [folder for WAV copies]
"""
import json
import pathlib
import sys
import zlib

import numpy as np
from scipy import signal
from scipy.io import wavfile

import dsp
from dsp import *  # noqa: F403
from speak import HERE, key


def squeeze(x, amount=0.6):
    """Bring quiet and loud syllables closer together."""
    level = np.sqrt(np.maximum(1e-9, signal.sosfiltfilt(signal.butter(2, 18 / (RATE / 2), output='sos'), x ** 2)))
    return x * (np.max(level) / np.maximum(level, 0.05 * np.max(level))) ** amount


def static(x, amount, a, b):
    """The noise of an open channel, with a short tail when the key is let go."""
    s = len(x) / RATE + 0.09
    n = samples(s)
    hiss = band(noise(s), a, b) * amount
    hiss[:samples(0.004)] *= np.linspace(0, 1, samples(0.004))
    click = band(noise(0.02), a, b) * decay(0.02, 0.0005, 0.004) * 0.5
    out = np.pad(x, (0, n - len(x))) + hiss
    out[:len(click)] += click
    out[-len(click):] += click
    return out


def helmet(x):
    y = squeeze(band(x, 260, 4600), 0.5)
    y = 0.8 * drive(y * 2.2, 1.6) + 0.25 * ring(y, 1150, 0.004)
    return static(echo_room(y, 0.12, 0.018, 3500, 0.25, 0.002), 0.012, 900, 5000)


def cab(x):
    y = squeeze(band(x, 170, 5600), 0.5)
    y = static(echo_room(drive(y * 2, 1.4), 0.22, 0.035, 2600, 0.3, 0.003), 0.008, 700, 4000)
    s = len(y) / RATE
    engine = low(tone(s, 54, 'saw') * (0.7 + 0.3 * tone(s, 11)) + 0.7 * noise(s), 210)
    return y + 0.05 * engine[:len(y)] * np.minimum(1, np.minimum(np.arange(len(y)), np.arange(len(y))[::-1]) / 1500)


def radio(x):
    y = squeeze(band(x, 330, 3700, 3), 0.7)
    return static(drive(y * 3, 2.2) * 0.8, 0.02, 700, 4200)


def whisper(x):
    # Swap the voice for breath, keeping the shape of the words
    f, t, z = signal.stft(x, RATE, nperseg=768, noverlap=576)
    breath = signal.istft(np.abs(z) * np.exp(2j * np.pi * dsp.rng.uniform(0, 1, z.shape)) * np.clip(f[:, None] / 700, 0.05, 1), RATE, nperseg=768, noverlap=576)[1][:len(x)]
    breath = np.pad(breath, (0, len(x) - len(breath)))
    y = squeeze(0.75 * band(x, 180, 7000) + 0.8 * breath, 0.45)
    return echo_room(y, 0.5, 0.09, 4200, 0.22, 0.02)


def bridge(x):
    y = squeeze(high(x, 80), 0.4)
    y = y + 0.35 * low(y, 240)
    y = echo_room(drive(y * 1.6, 1.2), 1.0, 0.17, 2400, 0.32, 0.018)
    return y


def robot(x):
    s = len(x) / RATE
    y = squeeze(band(x, 150, 7500), 0.6)
    comb = signal.lfilter([1], np.concatenate([[1], np.zeros(samples(1 / 180) - 1), [-0.62]]), y)
    y = 0.55 * y + 0.35 * comb / (np.max(np.abs(comb)) + 1e-9) * np.max(np.abs(y)) + 0.35 * y * tone(s, 62)[:len(y)]
    return echo_room(np.round(y * 48) / 48, 0.2, 0.03, 5000, 0.2, 0.004)


def computer(x):
    y = squeeze(high(x, 130), 0.5)
    doubled = 0.8 * y + 0.22 * np.pad(pitched(y, 1.006), (samples(0.011), 0))[:len(y)].copy() if len(y) > 1000 else y
    n = min(len(doubled), len(y))
    return echo_room(doubled[:n] + 0.12 * high(y[:n], 3200), 0.55, 0.09, 5200, 0.2, 0.012)


def hive(x):
    lows = pitched(np.pad(x, (0, samples(0.02))), 0.985)
    deep = signal.resample_poly(x, 1, 1)
    f, t, z = signal.stft(deep, RATE, nperseg=2048, noverlap=1536)
    # A second throat below the first: the same words with every partial moved down
    moved = np.zeros_like(z)
    for i in range(len(f)):
        j = int(i / 0.62)
        if j < len(f):
            moved[i] = z[j]
    under = signal.istft(moved, RATE, nperseg=2048, noverlap=1536)[1]
    s = max(len(lows), len(under), len(x)) / RATE + 0.01
    growl = low(noise(s), 90)
    y = mix(0.9 * x, (0.012, 0.55, lows), (0.0, 0.9, under[:len(x)]))
    y = squeeze(y * (1 + 1.4 * growl[:len(y)]), 0.35)
    # The words arrive with their own echo already around them
    ahead = echo_room(y[::-1], 0.5, 0.1, 2400, 0.28, 0.01)[::-1]
    return echo_room(drive(ahead * 1.5, 1.3), 0.9, 0.16, 2200, 0.3, 0.015)


CHAINS = {'helmet': helmet, 'cab': cab, 'radio': radio, 'whisper': whisper, 'bridge': bridge, 'robot': robot, 'computer': computer, 'hive': hive}
LEVELS = {'death': -17, 'hurt': -17, 'attack': -17}


def main(raw, copies=None):
    script = json.loads((HERE / 'lines.json').read_text())
    manifest = {}
    for group, casts in script.items():
        for who, cast in casts.items():
            name = (cast.get('name') or f'announcer-{who}').lower().replace(' ', '')
            clips, words = {}, {}
            for kind, lines in cast['lines'].items():
                for take, text in enumerate(lines):
                    path = pathlib.Path(raw) / f'{key(cast, text)}.npy'
                    if not path.exists():
                        print('missing', name, text)
                        continue
                    seed(zlib.crc32(text.encode()))
                    x = np.load(path).astype(float)
                    x = signal.resample_poly(x, 147, 80)  # 24000 to 44100
                    x = pitched(x, cast['pitch'])
                    clip = f'{kind}.{take}'
                    clips[clip] = finish(CHAINS[cast['chain']](x / (np.max(np.abs(x)) + 1e-9)), LEVELS.get(kind, -18))
                    words[clip] = text
                    if copies:
                        wavfile.write(f'{copies}/{name}-{clip}.wav', RATE, (clips[clip] * 32767).astype(np.int16))
            if not clips:
                continue
            manifest.setdefault(group, {})[who] = {'file': f'voice/{name}.mp3', 'clips': write_sprite(clips, ROOT / f'public/audio/voice/{name}.mp3', '56k', 32000), 'words': words}
            print(name, len(clips), flush=True)
    for group, value in manifest.items():
        save_manifest(group, value)


if __name__ == '__main__':
    main(*sys.argv[1:3])
