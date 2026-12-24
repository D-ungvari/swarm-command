"""Small synthesis toolkit shared by effects.py, creatures.py and voices.py. Everything is mono float at RATE."""
import json
import pathlib
import subprocess

import numpy as np
from scipy import signal

RATE = 44100
ROOT = pathlib.Path(__file__).resolve().parents[2]
rng = np.random.default_rng(1)


def seed(n):
    global rng
    rng = np.random.default_rng(n)


def uniform(a, b):
    return float(rng.uniform(a, b))


def samples(seconds):
    return max(1, round(seconds * RATE))


def times(seconds):
    return np.arange(samples(seconds)) / RATE


def noise(seconds):
    return rng.uniform(-1, 1, samples(seconds))


def curve(seconds, points, power=1.0):
    """Straight lines between (moment 0..1, value); values above zero can go in equal ratios with power=0."""
    at = np.linspace(0, 1, samples(seconds))
    x, y = zip(*points)
    if power == 0:
        return np.exp(np.interp(at, x, np.log(y)))
    return np.interp(at, x, y) ** power


def decay(seconds, attack=0.002, half=0.05):
    t = times(seconds)
    return np.minimum(1, t / max(attack, 1e-4)) * 0.5 ** (np.maximum(0, t - attack) / half) * np.minimum(1, (seconds - t) / min(0.02, seconds / 4))


def tone(seconds, freq, shape='sine', phase=None):
    """freq is a number or an array of samples(seconds)."""
    p = np.cumsum(np.broadcast_to(freq, samples(seconds)) / RATE) + (uniform(0, 1) if phase is None else phase)
    if shape == 'sine':
        return np.sin(2 * np.pi * p)
    if shape == 'saw':
        return 2 * (p % 1) - 1
    if shape == 'square':
        return np.where(p % 1 < 0.5, 1.0, -1.0)
    if shape == 'triangle':
        return 4 * np.abs(p % 1 - 0.5) - 1
    raise ValueError(shape)


def fm(seconds, freq, ratio, depth):
    f = np.broadcast_to(freq, samples(seconds))
    return np.sin(2 * np.pi * np.cumsum(f) / RATE + depth * np.sin(2 * np.pi * np.cumsum(f * ratio) / RATE))


def _sos(kind, cutoff, order):
    return signal.butter(order, np.clip(np.atleast_1d(cutoff) / (RATE / 2), 1e-4, 0.999) if kind == 'band' else min(0.999, cutoff / (RATE / 2)), {'low': 'lowpass', 'high': 'highpass', 'band': 'bandpass'}[kind], output='sos')


def low(x, f, order=2):
    return signal.sosfilt(_sos('low', f, order), x)


def high(x, f, order=2):
    return signal.sosfilt(_sos('high', f, order), x)


def band(x, a, b, order=2):
    return signal.sosfilt(_sos('band', (a, b), order), x)


def ring(x, freq, half):
    """A resonator that rings for a while: a struck plate, a bottle, a throat."""
    r = 0.5 ** (1 / (half * RATE))
    w = 2 * np.pi * freq / RATE
    y = signal.lfilter([1 - r], [1, -2 * r * np.cos(w), r * r], x)
    return y / (np.max(np.abs(y)) + 1e-9) * np.max(np.abs(x))


def moving(x, gain_at):
    """Filter that changes over time. gain_at(moments 0..1, frequencies) gives a gain table [frequency, moment]."""
    f, t, z = signal.stft(x, RATE, nperseg=1024, noverlap=768)
    z *= gain_at(t / max(t[-1], 1e-9), f[:, None])
    return signal.istft(z, RATE, nperseg=1024, noverlap=768)[1][:len(x)]


def closing(x, start, end, slope=4):
    """Low pass whose cutoff glides from start to end."""
    return moving(x, lambda m, f: 1 / (1 + (f / (start * (end / start) ** m)) ** slope))


def sweeping(x, start, end, width=0.35):
    """Band that glides from start to end."""
    return moving(x, lambda m, f: np.exp(-0.5 * (np.log(np.maximum(f, 1) / (start * (end / start) ** m)) / width) ** 2))


def drive(x, amount):
    return np.tanh(x * amount) / np.tanh(amount)


def crackle(seconds, per_second, half=0.004, a=800, b=6000):
    """Loose bits falling: many tiny knocks, thinning out."""
    x = np.zeros(samples(seconds))
    for _ in range(int(per_second * seconds)):
        at = int(rng.beta(1, 2.5) * (len(x) - 1))
        n = min(len(x) - at, samples(half * 6))
        x[at:at + n] += rng.uniform(0.2, 1) * np.sin(2 * np.pi * rng.uniform(a, b) * np.arange(n) / RATE) * 0.5 ** (np.arange(n) / RATE / half)
    return x


def bubbles(seconds, count, a=200, b=1400, rise=1.6, half=0.02):
    """Wet pops with a rising pitch."""
    x = np.zeros(samples(seconds))
    for _ in range(count):
        at = int(rng.beta(1.2, 2.2) * len(x) * 0.9)
        length = uniform(half, half * 4)
        n = min(len(x) - at, samples(length))
        f = np.exp(uniform(np.log(a), np.log(b))) * np.linspace(1, rise, n)
        x[at:at + n] += uniform(0.3, 1) * np.sin(2 * np.pi * np.cumsum(f) / RATE) * np.hanning(n)
    return x


def echo_room(x, seconds=0.5, half=0.08, bright=3500, wet=0.25, gap=0.012):
    tail = low(noise(seconds), bright) * 0.5 ** (times(seconds) / half)
    tail[:samples(gap)] = 0
    tail /= np.sqrt(np.sum(tail ** 2)) + 1e-9
    out = np.concatenate([x, np.zeros(len(tail) - 1)])
    return out + wet * signal.fftconvolve(x, tail)


def pitched(x, ratio):
    """Play faster (above 1) or slower."""
    return np.interp(np.arange(0, len(x) - 1, ratio), np.arange(len(x)), x)


def mix(*layers):
    """Layers are arrays or (start in seconds, gain, array)."""
    placed = [(0, 1, one) if isinstance(one, np.ndarray) else one for one in layers]
    out = np.zeros(max(samples(at) + len(x) for at, _, x in placed))
    for at, gain, x in placed:
        i = round(at * RATE)
        out[i:i + len(x)] += gain * x
    return out


def loudness(x):
    """Loudest 100 ms after a filter close to how ears weigh it, in decibels."""
    y = high(x, 300, 1)
    n = samples(0.1)
    power = np.convolve(y ** 2, np.ones(n) / n, 'same') if len(y) > n else np.array([np.mean(y ** 2)])
    return 10 * np.log10(np.max(power) + 1e-12)


def finish(x, level=-16.0, top=0.89):
    """Trim silence, set the loudness and keep peaks under the ceiling."""
    x = high(x, 28)
    loud = np.nonzero(np.abs(x) > 0.004 * np.max(np.abs(x)))[0]
    x = x[loud[0]:loud[-1] + 1].copy()
    n = min(len(x) // 4, samples(0.012))
    x[-n:] *= np.linspace(1, 0, n)
    x *= 10 ** ((level - loudness(x)) / 20)
    peak = np.max(np.abs(x))
    if peak > top:
        x = np.where(np.abs(x) > top * 0.6, np.sign(x) * (top * 0.6 + top * 0.4 * np.tanh((np.abs(x) - top * 0.6) / (top * 0.4))), x)
    return x


def write_sprite(clips, target, bitrate, rate=RATE, gap=0.08):
    """All clips in one MP3; returns {name: [start, length]} in seconds."""
    places, parts, at = {}, [], 0
    for name, x in clips.items():
        places[name] = [round(at / RATE, 4), round(len(x) / RATE, 4)]
        parts += [x, np.zeros(samples(gap))]
        at += len(x) + samples(gap)
    target = pathlib.Path(target)
    target.parent.mkdir(parents=True, exist_ok=True)
    raw = (np.clip(np.concatenate(parts), -1, 1) * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-ar', str(rate), '-c:a', 'libmp3lame', '-b:a', bitrate, '-map_metadata', '-1', '-fflags', '+bitexact', str(target)], input=raw, check=True)
    return places


def save_manifest(part, value):
    path = ROOT / 'src/audio/manifest.json'
    data = json.loads(path.read_text()) if path.exists() else {}
    data[part] = value
    path.write_text(json.dumps(dict(sorted(data.items())), separators=(',', ':')) + '\n')
