"""Weapons, impacts, abilities, structures and interface sounds, made from oscillators and noise.

    python effects.py [folder for WAV copies]
"""
import sys
import zlib

import numpy as np
from scipy.io import wavfile

from dsp import *  # noqa: F403

SOUNDS = {}


def sound(*names, level=-16.0, takes=1):
    """Register a recipe. It gets the name's index and the number of the take."""
    def add(make):
        for i, name in enumerate(names):
            for take in range(takes):
                SOUNDS[f'{name}.{take}' if takes > 1 else name] = (make, i, take, level)
        return make
    return add


# ---- Building blocks -------------------------------------------------------------------------------------------------
def shot(seconds, thump, crack, bright=9000, grit=2.5):
    """One round leaving a barrel: click, thump and the crack of air."""
    body = tone(seconds, curve(seconds, [(0, thump * 3), (0.12, thump), (1, thump * 0.6)], 0), phase=0) * decay(seconds, 0.001, 0.028)
    air = closing(noise(seconds), bright, crack * 0.4) * decay(seconds, 0.0005, 0.018)
    snap = band(noise(seconds), crack, crack * 3) * decay(seconds, 0.0003, 0.006)
    return drive(0.9 * body + 0.9 * air + 0.8 * snap, grit)


def clank(seconds, base, half=0.05, bright=1.0):
    """Metal on metal: a handful of partials that don't belong to one note."""
    x = np.zeros(samples(seconds))
    for k, ratio in enumerate((1, 1.83, 2.41, 3.37, 4.61, 6.13)):
        x += tone(seconds, base * ratio * uniform(0.98, 1.02)) * decay(seconds, 0.0008, half / (1 + 0.5 * k)) * bright ** k * 0.8 ** k
    return x + 0.6 * high(noise(seconds), 3000) * decay(seconds, 0.0005, 0.004)


def boom(seconds, deep, bright, half, bits=40, wet=0.25):
    sub = tone(seconds, curve(seconds, [(0, deep * 3.2), (0.1, deep * 1.3), (1, deep * 0.6)], 0), phase=0) * decay(seconds, 0.002, half * 0.9)
    blast = closing(noise(seconds), bright, 160) * decay(seconds, 0.001, half)
    flutter = 1 + 0.5 * low(noise(seconds), 22) * 6
    rumble = low(noise(seconds), 260) * decay(seconds, 0.02, half * 1.8) * flutter
    x = drive(1.3 * sub + 1.5 * blast + 1.6 * rumble, 2.2)
    return echo_room(x + 0.16 * crackle(seconds, bits, 0.005, 500, 4200), 0.7, 0.13, 2200, wet)


def whoosh(seconds, start, end, width=0.4, attack=0.3):
    return sweeping(noise(seconds), start, end, width) * curve(seconds, [(0, 0), (attack, 1), (1, 0)], 1.5)


def rocket(seconds, pitch=1.0):
    hiss = closing(noise(seconds), 7000 * pitch, 900) * curve(seconds, [(0, 1), (0.15, 0.7), (1, 0)], 1.4)
    roar = low(noise(seconds), 420 * pitch) * curve(seconds, [(0, 0.2), (0.1, 1), (1, 0)], 1.2)
    return drive(hiss + 1.8 * roar, 1.8) + 0.5 * np.pad(shot(0.12, 95 * pitch, 1400), (0, samples(seconds) - samples(0.12)))


def splat(seconds, size=1.0, bits=10):
    body = closing(noise(seconds), 3800 / size, 240) * decay(seconds, 0.003, 0.035 * size)
    slap = tone(seconds, curve(seconds, [(0, 260 / size), (1, 70 / size)], 0)) * decay(seconds, 0.002, 0.03 * size)
    return drive(1.4 * body + slap + 0.55 * bubbles(seconds, bits, 180 / size, 1500 / size), 1.8)


def sizzle(seconds, half):
    grain = np.abs(low(noise(seconds), 60)) * 9
    return high(noise(seconds), 3500) * grain * decay(seconds, 0.02, half)


def spit(seconds, start, end, wet=6):
    push = sweeping(noise(seconds), start, end, 0.45) * decay(seconds, 0.006, 0.04)
    throat = tone(seconds, curve(seconds, [(0, start * 0.32), (1, end * 0.2)], 0), 'saw') * decay(seconds, 0.004, 0.03)
    return drive(2 * push + 0.5 * low(throat, 1800) + 0.4 * bubbles(seconds, wet, 260, 1700), 1.7)


def slash(seconds, start, end):
    """Something sharp going through the air and landing."""
    air = whoosh(seconds, start, end, 0.28, 0.35)
    hit = np.zeros(samples(seconds))
    at = samples(seconds * 0.4)
    n = len(hit) - at
    hit[at:] = (band(noise(seconds), 900, 5200) * decay(seconds, 0.0008, 0.014) + 0.7 * tone(seconds, 150) * decay(seconds, 0.001, 0.02))[:n]
    return air + 1.2 * hit


def servo(seconds, a, b, rough=0.4):
    f = curve(seconds, [(0, a), (0.2, (a * b) ** 0.5), (0.85, b), (1, b * 0.8)], 0)
    whine = low(tone(seconds, f, 'saw') + 0.6 * tone(seconds, f * 1.503, 'square'), 2600)
    return (whine * (1 - rough + rough * tone(seconds, 33, 'triangle')) + 0.3 * band(noise(seconds), 500, 2500)) * curve(seconds, [(0, 0), (0.06, 1), (0.9, 0.8), (1, 0)])


def hum(seconds, f, beat=5):
    return sum(tone(seconds, f * k) / k for k in (1, 2, 3, 5)) * (0.75 + 0.25 * tone(seconds, beat))


def chime(seconds, notes, step, half=0.16, colour=2.0):
    x = np.zeros(samples(seconds))
    for i, f in enumerate(notes):
        at = samples(i * step) - 1
        n = len(x) - at
        x[at:] += (fm(seconds, f, colour, curve(seconds, [(0, 1.6), (0.25, 0.3), (1, 0)])) * decay(seconds, 0.003, half))[:n]
    return x


def gasp(seconds, f, rough=0.6):
    """Living pressure: a rough low voice behind closed teeth."""
    wobble = f * (1 + 0.05 * low(noise(seconds), 14) * 8)
    source = tone(seconds, wobble, 'saw') * (1 - rough + rough * tone(seconds, wobble * 0.5, 'square'))
    return band(source + 0.5 * noise(seconds), 140, 2100) * curve(seconds, [(0, 0), (0.2, 1), (1, 0)])


# ---- Terran weapons --------------------------------------------------------------------------------------------------
@sound('rifle', level=-19, takes=4)
def rifle(_, take):
    one = lambda: shot(0.11, uniform(125, 150), uniform(1700, 2300))  # noqa: E731
    return echo_room(mix((0, 1, one()), (0.055, 0.85, one()), (0.11, 0.8, one())), 0.35, 0.05, 3000, 0.22)


@sound('grenade', level=-17, takes=3)
def grenade(_, take):
    return echo_room(mix(drive(tone(0.2, curve(0.2, [(0, 330), (0.2, 95), (1, 60)], 0)) * decay(0.2, 0.001, 0.04), 2), (0, 0.6, band(noise(0.2), 300, 1500) * decay(0.2, 0.001, 0.025)), (0.13, 0.25, clank(0.12, 620, 0.015))), 0.3, 0.05, 2500, 0.2)


@sound('pistols', level=-19, takes=3)
def pistols(_, take):
    return echo_room(mix((0, 1, shot(0.1, 170, 2600, 11000, 3)), (0.075, 0.95, shot(0.1, 190, 2900, 11000, 3))), 0.3, 0.05, 3500, 0.2)


@sound('longrifle', level=-17, takes=2)
def longrifle(_, take):
    return echo_room(mix(shot(0.25, 90, 2300, 12000, 3), (0, 0.35, whoosh(0.3, 6000, 900))), 0.8, 0.14, 3200, 0.35)


@sound('flame', 'flame-wide', level=-17, takes=2)
def flame(i, take):
    s = 0.62
    roar = closing(noise(s), 3600 - 1200 * i, 420) * curve(s, [(0, 0), (0.08, 1), (0.6, 0.7), (1, 0)])
    return drive(roar * (1 + 2.2 * low(noise(s), 28) * 3) + 1.4 * low(noise(s), 180) * curve(s, [(0, 0), (0.15, 1), (1, 0)]), 1.7)


@sound('cannon', level=-15, takes=3)
def cannon(_, take):
    return echo_room(mix(boom(0.5, 62, 5200, 0.06, 0, 0), (0, 0.7, shot(0.2, 80, 1500, 8000, 4)), (0.28, 0.12, clank(0.2, 410, 0.03))), 0.8, 0.12, 2400, 0.25)


@sound('siegecannon', level=-12, takes=3)
def siegecannon(_, take):
    return echo_room(mix(boom(0.9, 44, 7000, 0.12, 12, 0), (0, 0.9, shot(0.3, 60, 1300, 10000, 5)), (0.5, 0.15, clank(0.3, 260, 0.05)), (0.02, 0.35, whoosh(0.7, 2400, 260))), 1.4, 0.24, 1900, 0.4)


@sound('thorcannon', level=-14, takes=2)
def thorcannon(_, take):
    return echo_room(mix((0, 1, boom(0.4, 55, 6000, 0.055, 0, 0)), (0, 0.6, shot(0.2, 75, 1900, 9000, 5)), (0.11, 0.9, boom(0.4, 50, 5200, 0.055, 0, 0)), (0.11, 0.6, shot(0.2, 70, 1700, 9000, 5))), 0.9, 0.15, 2200, 0.3)


@sound('missiles', 'missile-heavy', level=-17, takes=2)
def missiles(i, take):
    return echo_room(mix((0, 1, rocket(0.55, 1 - 0.25 * i)), (0.07, 0.85, rocket(0.5, 1.08 - 0.25 * i))), 0.4, 0.07, 2600, 0.18)


@sound('autocannon', level=-18, takes=3)
def autocannon(_, take):
    return echo_room(mix(*[(k * 0.042, 1 - 0.1 * k, shot(0.1, 105, 1500, 7500, 4)) for k in range(4)]), 0.35, 0.06, 2600, 0.2)


@sound('turretgun', level=-19, takes=2)
def turretgun(_, take):
    return mix(*[(k * 0.06, 1, shot(0.09, 150, 2500, 9000, 3)) for k in range(3)])


@sound('laser', level=-20, takes=4)
def laser(_, take):
    s = 0.2
    f = curve(s, [(0, 2300 * uniform(0.94, 1.06)), (0.2, 900), (1, 260)], 0)
    return echo_room(drive(fm(s, f, 1.51, 2.2) * decay(s, 0.001, 0.035) + 0.5 * tone(s, 95) * decay(s, 0.002, 0.03) + 0.3 * high(noise(s), 2500) * decay(s, 0.001, 0.01), 1.8), 0.4, 0.07, 3500, 0.2)


@sound('torch', level=-22, takes=3)
def torch(_, take):
    s = 0.32
    arc = tone(s, 118 * uniform(0.95, 1.05), 'saw') * (np.abs(low(noise(s), 90)) * 9)
    return (band(arc + 0.6 * noise(s), 700, 7000) + 0.3 * crackle(s, 90, 0.003, 2500, 7500)) * curve(s, [(0, 0), (0.05, 1), (0.7, 0.8), (1, 0)])


@sound('zoneshot', level=-14, takes=2)
def zoneshot(_, take):
    s = 0.6
    return echo_room(mix(boom(0.5, 58, 8000, 0.05, 0, 0), (0, 0.5, fm(s, curve(s, [(0, 1700), (1, 210)], 0), 0.5, 2) * decay(s, 0.001, 0.07))), 1.1, 0.2, 2600, 0.35)


# ---- Zerg weapons ----------------------------------------------------------------------------------------------------
@sound('claws', level=-20, takes=5)
def claws(_, take):
    return mix((0, 1, slash(0.13, 2600 * uniform(0.85, 1.2), 5200)), (0.05, 0.7, slash(0.12, 3300 * uniform(0.85, 1.2), 1700)))


@sound('scythe', level=-15, takes=3)
def scythe(_, take):
    return mix(slash(0.42, 420 * uniform(0.9, 1.1), 1500), (0.13, 0.8, boom(0.3, 62, 1900, 0.04, 10, 0.1)), (0.14, 0.35, crackle(0.2, 90, 0.006, 400, 2400)))


@sound('acid', level=-18, takes=4)
def acid(_, take):
    return mix(spit(0.26, 1500 * uniform(0.85, 1.15), 420), (0.08, 0.14, sizzle(0.3, 0.06)))


@sound('plasma', level=-17, takes=2)
def plasma(_, take):
    return mix(spit(0.34, 900, 230, 8), (0, 0.5, fm(0.3, curve(0.3, [(0, 420), (1, 90)], 0), 1.4, 3) * decay(0.3, 0.004, 0.06)))


@sound('needles', level=-19, takes=4)
def needles(_, take):
    one = lambda: mix(whoosh(0.09, 6200 * uniform(0.85, 1.15), 2600, 0.25, 0.12), (0, 0.8, band(noise(0.05), 1600, 5200) * decay(0.05, 0.0006, 0.006)), (0, 0.6, tone(0.05, curve(0.05, [(0, 500), (1, 170)], 0)) * decay(0.05, 0.001, 0.012)))  # noqa: E731
    return mix((0, 1, one()), (0.05, 0.9, one()), (0.02, 0.2, gasp(0.14, 210)))


@sound('spines', level=-15, takes=3)
def spines(_, take):
    rip = low(noise(0.7), 900) * (0.4 + np.abs(low(noise(0.7), 30)) * 7) * curve(0.7, [(0, 0), (0.1, 1), (1, 0)])
    stabs = [(0.05 + k * 0.07, 0.8 - 0.07 * k, slash(0.12, 900, 2800)) for k in range(7)]
    return mix(drive(1.8 * rip, 1.6), *stabs, (0, 0.6, tone(0.3, curve(0.3, [(0, 90), (1, 38)], 0)) * decay(0.3, 0.004, 0.08)))


@sound('glaive', level=-19, takes=3)
def glaive(_, take):
    s = 0.36
    spin = 0.5 + 0.5 * tone(s, curve(s, [(0, 26), (1, 44)]))
    return mix(whoosh(s, 1700 * uniform(0.9, 1.1), 3600, 0.3, 0.2) * spin, (0, 0.5, spit(0.2, 2100, 800, 3)))


@sound('burst', level=-14, takes=3)
def burst(_, take):
    return echo_room(mix(splat(0.5, 1.7, 26), (0, 0.8, boom(0.35, 70, 2600, 0.05, 0, 0)), (0.06, 0.3, sizzle(0.9, 0.2))), 0.4, 0.07, 2000, 0.15)


@sound('gland', level=-18, takes=2)
def gland(_, take):
    return mix(spit(0.34, 640, 1500, 9), (0, 0.6, gasp(0.24, 88)))


@sound('launch-brood', level=-17, takes=2)
def launch_brood(_, take):
    return mix(splat(0.35, 1.8, 9), (0.03, 0.8, whoosh(0.5, 380, 900, 0.4)), (0.05, 0.5, gasp(0.4, 130)))


@sound('tentacle', level=-15, takes=2)
def tentacle(_, take):
    return mix(whoosh(0.3, 380, 1900, 0.4, 0.6), (0.17, 1, slash(0.2, 1000, 700)), (0.2, 0.9, splat(0.3, 1.4, 6)))


@sound('nibble', level=-23, takes=3)
def nibble(_, take):
    return mix((0, 1, slash(0.08, 3800, 6400)), (0.04, 0.4, gasp(0.08, 420)))


# ---- Impacts and deaths ----------------------------------------------------------------------------------------------
@sound('hit-small', level=-20, takes=3)
def hit_small(_, take):
    return boom(0.3, 95, 4200, 0.03, 60, 0.12)


@sound('hit-big', level=-14, takes=3)
def hit_big(_, take):
    return boom(0.9, 46, 5200, 0.11, 70, 0.3)


@sound('hit-acid', level=-20, takes=3)
def hit_acid(_, take):
    return mix(splat(0.24, 1.0, 8), (0.03, 0.25, sizzle(0.45, 0.09)))


@sound('wreck-small', level=-15, takes=2)
def wreck_small(_, take):
    return mix(boom(0.9, 58, 5600, 0.1, 80, 0.3), (0.08, 0.2, clank(0.5, 330, 0.08)), (0.3, 0.12, clank(0.4, 510, 0.05)))


@sound('wreck-big', level=-11, takes=2)
def wreck_big(_, take):
    return mix(boom(1.5, 38, 6200, 0.2, 90, 0.4), (0.22, 0.7, boom(1.1, 50, 4200, 0.12, 60, 0.3)), (0.5, 0.18, clank(0.9, 170, 0.16)), (0.8, 0.12, clank(0.6, 260, 0.1)))


@sound('collapse', level=-10, takes=2)
def collapse(_, take):
    slide = low(noise(1.8), 700) * (0.4 + np.abs(low(noise(1.8), 12)) * 11) * curve(1.8, [(0, 0), (0.2, 1), (1, 0)], 1.4)
    return mix(boom(1.6, 34, 6000, 0.24, 120, 0.45), (0.35, 0.8, boom(1.2, 44, 3600, 0.16, 90, 0.3)), (0.2, 0.9, slide), (0.6, 0.15, clank(1.0, 120, 0.2)), (1.0, 0.1, clank(0.7, 210, 0.12)))


@sound('squish-small', 'squish', 'squish-big', takes=2, level=-17)
def squish(i, take):
    size = (0.8, 1.2, 2.1)[i]
    return echo_room(mix(splat(0.3 + 0.25 * i, size, 8 + 9 * i), (0.04, 0.4, crackle(0.25 + 0.1 * i, 70, 0.006, 300, 2200)), (0, 0.6 * i, boom(0.5, 52, 1500, 0.06, 0, 0))), 0.35, 0.06, 1800, 0.15)


@sound('hive-burst', level=-10, takes=2)
def hive_burst(_, take):
    return echo_room(mix(boom(1.2, 36, 2600, 0.2, 0, 0.2), splat(1.0, 2.6, 60), (0.3, 0.7, splat(0.9, 2.0, 40)), (0.05, 0.9, gasp(1.4, 52)), (0.4, 0.2, sizzle(1.2, 0.3))), 0.8, 0.16, 1500, 0.3)


# ---- Abilities -------------------------------------------------------------------------------------------------------
@sound('stim', level=-19)
def stim(_, take):
    return mix(high(noise(0.12), 4200) * decay(0.12, 0.002, 0.025), (0.09, 0.9, whoosh(0.35, 700, 3800, 0.4, 0.7)), (0.16, 0.6, tone(0.09, 58) * decay(0.09, 0.004, 0.03)), (0.31, 0.6, tone(0.09, 58) * decay(0.09, 0.004, 0.03)))


@sound('siege-up', level=-15)
def siege_up(_, take):
    return echo_room(mix((0, 0.7, servo(0.9, 70, 190)), (0.15, 0.5, clank(0.4, 190, 0.07)), (0.9, 0.9, servo(0.8, 120, 260)), (1.55, 1, clank(0.5, 130, 0.1)), (1.55, 1, boom(0.5, 48, 1700, 0.07, 20, 0.1))), 0.5, 0.09, 1900, 0.2)


@sound('siege-down', level=-16)
def siege_down(_, take):
    return echo_room(mix((0, 0.8, high(noise(0.5), 2400) * decay(0.5, 0.01, 0.1)), (0.1, 0.8, servo(1.0, 230, 80)), (1.0, 1, clank(0.5, 210, 0.08))), 0.5, 0.09, 1900, 0.2)


@sound('cloak', 'decloak', level=-20)
def cloak(i, take):
    s = 0.9
    f = curve(s, [(0, 380), (1, 1500)] if i == 0 else [(0, 1500), (1, 380)], 0)
    shimmer = sum(tone(s, f * r) for r in (1, 1.007, 1.498, 2.013)) * (0.6 + 0.4 * tone(s, 17))
    return echo_room(0.3 * shimmer * curve(s, [(0, 0), (0.2, 1), (1, 0)]) + 0.8 * whoosh(s, 900, 5200, 0.5, 0.4), 0.8, 0.16, 5000, 0.4)


@sound('yamato-charge', level=-16)
def yamato_charge(_, take):
    s = 1.9
    f = curve(s, [(0, 48), (0.85, 210), (1, 240)], 0)
    whine = tone(s, f * 4.02, 'triangle') * curve(s, [(0, 0), (1, 0.5)], 2)
    return echo_room(drive((tone(s, f, 'saw') * 0.6 + tone(s, f * 1.01, 'saw') * 0.6 + whine) * curve(s, [(0, 0.05), (0.92, 1), (1, 0)], 1.6), 1.6), 0.5, 0.1, 2500, 0.2)


@sound('yamato-hit', level=-9)
def yamato_hit(_, take):
    s = 1.6
    return mix(boom(s, 31, 9000, 0.3, 80, 0.5), (0, 0.5, fm(s, curve(s, [(0, 1300), (0.3, 180), (1, 60)], 0), 1.7, 4) * decay(s, 0.002, 0.16)))


@sound('snipe', level=-13)
def snipe(_, take):
    return echo_room(mix(shot(0.4, 62, 2100, 14000, 5), (0, 0.6, whoosh(0.5, 8000, 700, 0.3, 0.08)), (0, 0.4, fm(0.3, curve(0.3, [(0, 3100), (1, 500)], 0), 2, 2) * decay(0.3, 0.001, 0.05))), 1.5, 0.28, 3200, 0.5)


@sound('emp', level=-13)
def emp(_, take):
    s = 1.1
    zap = fm(s, curve(s, [(0, 2600), (0.12, 500), (1, 55)], 0), 0.71, curve(s, [(0, 7), (1, 1)])) * decay(s, 0.002, 0.16)
    return echo_room(drive(zap + 0.35 * crackle(s, 130, 0.003, 2000, 8000) + 0.9 * tone(s, curve(s, [(0, 120), (1, 32)], 0)) * decay(s, 0.003, 0.18), 1.8), 0.9, 0.16, 4200, 0.35)


@sound('charge-beep', level=-20)
def charge_beep(_, take):
    return mix(*[(at, 1, tone(0.05, 1900, 'triangle') * decay(0.05, 0.001, 0.015)) for at in (0, 0.22, 0.4, 0.54, 0.64, 0.72, 0.78)])


@sound('lock', level=-19)
def lock(_, take):
    return mix(*[(0.09 * k, 1, fm(0.08, 950 + 190 * k, 2, 1) * decay(0.08, 0.002, 0.025)) for k in range(4)], (0.38, 1, fm(0.3, 1750, 2, 1.2) * decay(0.3, 0.002, 0.07)))


@sound('boost', level=-16)
def boost(_, take):
    return echo_room(mix(rocket(1.2, 0.7), (0, 0.6, whoosh(1.0, 300, 2600, 0.5, 0.3))), 0.5, 0.1, 2200, 0.2)


@sound('heal', level=-24, takes=2)
def heal(_, take):
    s = 0.7
    return (0.5 * tone(s, 660) + 0.4 * tone(s, 990 * uniform(0.99, 1.01)) + 0.2 * band(noise(s), 2500, 6000)) * (0.6 + 0.4 * tone(s, 11)) * curve(s, [(0, 0), (0.2, 1), (1, 0)])


@sound('load', 'unload', level=-19)
def load(i, take):
    return mix((0, 0.8, high(noise(0.25), 2600) * decay(0.25, 0.01, 0.05)), (0.06, 0.8, servo(0.3, 210 - 80 * i, 130 + 80 * i)), (0.32, 0.9, clank(0.25, 300, 0.04)))


@sound('transform-up', 'transform-down', level=-17)
def transform(i, take):
    a, b = (90, 330) if i == 0 else (330, 90)
    return mix((0, 0.9, servo(0.55, a, b)), (0.12, 0.4, clank(0.25, 420, 0.04)), (0.5, 0.8, servo(0.4, a * 1.4, b)), (0.85, 0.9, clank(0.35, 260, 0.06)), (0.2, 0.5, whoosh(0.8, 400, 1600) if i == 0 else whoosh(0.8, 1600, 400)))


@sound('zone', level=-16)
def zone(_, take):
    return mix(servo(0.7, 110, 280), (0.55, 1, fm(0.6, 330, 1.5, 1.6) * decay(0.6, 0.004, 0.13)), (0.75, 0.8, fm(0.6, 495, 1.5, 1.6) * decay(0.6, 0.004, 0.13)))


@sound('scan', level=-18)
def scan(_, take):
    s = 1.5
    ping = fm(s, curve(s, [(0, 1250), (0.3, 1650), (1, 1600)]), 1.002, 1.2) * decay(s, 0.01, 0.22)
    return echo_room(mix(ping, (0.18, 0.5, ping), (0, 0.6, whoosh(1.3, 500, 4200, 0.35, 0.35))), 1.0, 0.2, 4500, 0.4)


@sound('drop', level=-13)
def drop(_, take):
    return mix((0, 0.8, whoosh(0.8, 3200, 420, 0.3, 0.85)), (0.7, 1, boom(0.8, 46, 3800, 0.09, 60, 0.25)), (0.75, 0.4, clank(0.5, 190, 0.08)))


@sound('jump', level=-12)
def jump(_, take):
    s = 1.6
    rise = tone(s, curve(s, [(0, 40), (0.7, 330), (1, 60)], 0), 'saw') * curve(s, [(0, 0), (0.68, 1), (0.74, 0.2), (1, 0)], 1.5)
    return echo_room(mix(low(rise, 1500), (0, 0.8, whoosh(1.2, 260, 5200, 0.5, 0.9)), (1.1, 1, boom(0.8, 40, 5000, 0.1, 0, 0.2))), 1.0, 0.2, 2600, 0.4)


@sound('gadget', level=-18)
def gadget(_, take):
    return mix(servo(0.4, 420, 900, 0.2), (0.36, 0.8, clank(0.25, 520, 0.04)), (0.45, 0.7, fm(0.35, 1180, 2, 1) * decay(0.35, 0.003, 0.07)))


@sound('jam', level=-17)
def jam(_, take):
    s = 0.9
    return drive(fm(s, 210 + 160 * np.sign(tone(s, 19)), 3.07, 3) * curve(s, [(0, 0), (0.05, 1), (0.8, 0.7), (1, 0)]) + 0.4 * crackle(s, 90, 0.003, 1500, 7000), 1.5)


@sound('bile-launch', level=-15)
def bile_launch(_, take):
    return mix(gasp(0.45, 74), (0.18, 1.2, spit(0.45, 520, 1700, 12)), (0.2, 0.8, boom(0.3, 70, 1500, 0.04, 0, 0)))


@sound('bile-hit', level=-13, takes=2)
def bile_hit(_, take):
    return mix(boom(0.8, 48, 3400, 0.09, 20, 0.2), splat(0.7, 1.9, 24), (0.08, 0.3, sizzle(1.0, 0.22)))


@sound('fungal', level=-16)
def fungal(_, take):
    s = 1.1
    grow = bubbles(s, 60, 160, 1300, 1.8, 0.03) * curve(s, [(0, 0.2), (0.4, 1), (1, 0)])
    return mix(splat(0.4, 1.5, 6), grow, (0, 0.8, low(noise(s), 500) * (np.abs(low(noise(s), 25)) * 8) * curve(s, [(0, 0), (0.4, 1), (1, 0)])))


@sound('cloud', level=-18)
def cloud(_, take):
    return mix(whoosh(1.5, 900, 260, 0.7, 0.2), (0, 0.4, gasp(0.9, 96)), (0.1, 0.25, sizzle(1.2, 0.3)))


@sound('abduct', level=-16)
def abduct(_, take):
    return mix(whoosh(0.35, 500, 2600, 0.4, 0.8), (0.3, 1, splat(0.25, 1.1, 5)), (0.42, 0.9, whoosh(0.6, 2200, 300, 0.4, 0.3)), (0.4, 0.6, gasp(0.6, 82)))


@sound('spray', level=-18)
def spray(_, take):
    s = 1.3
    return mix(band(noise(s), 700, 4600) * (0.5 + np.abs(low(noise(s), 35)) * 5) * curve(s, [(0, 0), (0.1, 1), (0.8, 0.8), (1, 0)]), (0, 0.4, bubbles(s, 40, 260, 1500)))


@sound('consume', level=-17)
def consume(_, take):
    return mix(gasp(1.1, 62), (0, 0.8, bubbles(1.1, 40, 120, 700, 0.6, 0.05)), (0.7, 0.8, splat(0.3, 1.5, 5)))


@sound('neural', level=-17)
def neural(_, take):
    s = 1.1
    return echo_room(0.5 * tone(s, curve(s, [(0, 260), (0.5, 520), (1, 410)], 0) * (1 + 0.04 * tone(s, 9))) * curve(s, [(0, 0), (0.3, 1), (1, 0)]) + 0.6 * whoosh(s, 400, 2100) + 0.4 * bubbles(s, 20), 0.6, 0.12, 2500, 0.3)


@sound('transfuse', level=-18)
def transfuse(_, take):
    s = 0.9
    pulse = tone(s, curve(s, [(0, 150), (0.5, 290), (1, 230)])) * (0.5 + 0.5 * tone(s, 7))
    return mix(pulse * curve(s, [(0, 0), (0.2, 1), (1, 0)]), (0, 0.8, bubbles(s, 30, 300, 1300, 1.7)), (0.05, 0.5, whoosh(0.6, 500, 1500)))


@sound('inject', level=-17)
def inject(_, take):
    return mix(spit(0.3, 700, 1500, 8), (0.18, 0.9, splat(0.4, 1.4, 12)), (0.3, 0.6, bubbles(0.8, 26, 140, 620, 1.7, 0.05)))


@sound('tumor', level=-18)
def tumor(_, take):
    return mix(splat(0.5, 1.8, 14), (0.15, 0.8, low(noise(0.9), 420) * np.abs(low(noise(0.9), 14)) * 10 * curve(0.9, [(0, 0), (0.3, 1), (1, 0)])))


@sound('burrow', 'unburrow', level=-18)
def burrow(i, take):
    s = 0.7
    dig = low(noise(s), 1100 + 900 * i) * (0.2 + np.abs(low(noise(s), 26)) * 9)
    return mix(dig * curve(s, [(0, 0.2), (0.3, 1), (1, 0)] if i == 0 else [(0, 0), (0.6, 1), (1, 0)]), (0.05, 0.4, crackle(0.6, 80, 0.006, 300, 1900)))


@sound('morph', level=-17)
def morph(_, take):
    return mix(bubbles(1.2, 50, 130, 800, 1.5, 0.05), (0, 0.7, gasp(1.0, 70)), (0.6, 0.8, splat(0.4, 1.6, 10)))


@sound('locusts', level=-18)
def locusts(_, take):
    s = 1.0
    wings = tone(s, 180 + 30 * tone(s, 6), 'saw') * (0.5 + 0.5 * tone(s, 41))
    return mix(0.5 * band(wings, 300, 3200) * curve(s, [(0, 0), (0.4, 1), (1, 0)]), (0, 0.9, splat(0.3, 1.2, 8)), (0.25, 0.8, splat(0.3, 1.1, 8)))


# ---- Work and structures ---------------------------------------------------------------------------------------------
@sound('mine-ore', level=-25, takes=4)
def mine_ore(_, take):
    s = 0.22
    return clank(s, uniform(1500, 2100), 0.03) * 0.6 + 0.6 * crackle(s, 60, 0.004, 2500, 7000)


@sound('mine-ore-claw', level=-25, takes=3)
def mine_ore_claw(_, take):
    return mix(slash(0.12, 1900, 3600), (0.05, 0.6, crackle(0.2, 80, 0.004, 1800, 5200)))


@sound('mine-gas', level=-25, takes=2)
def mine_gas(_, take):
    return band(noise(0.6), 900, 3800) * curve(0.6, [(0, 0), (0.15, 1), (1, 0)], 1.4) + 0.3 * bubbles(0.6, 12, 200, 700)


@sound('place', level=-18)
def place(_, take):
    return mix((0, 1, fm(0.12, 520, 2, 1) * decay(0.12, 0.002, 0.03)), (0.07, 1, fm(0.25, 780, 2, 1) * decay(0.25, 0.002, 0.05)), (0.02, 0.4, clank(0.2, 240, 0.03)))


@sound('found', level=-16)
def found(_, take):
    return mix(boom(0.6, 52, 1900, 0.06, 40, 0.15), (0.12, 0.35, clank(0.4, 230, 0.06)), (0.35, 0.8, torch(0, 0)), (0.7, 0.7, torch(0, 0)))


@sound('found-zerg', level=-16)
def found_zerg(_, take):
    return mix(splat(0.5, 1.9, 14), (0.1, 0.9, gasp(0.8, 60)), (0.2, 0.7, bubbles(1.0, 40, 120, 600, 1.6, 0.05)))


@sound('built', level=-15)
def built(_, take):
    return echo_room(mix(servo(0.5, 90, 230), (0.45, 0.8, clank(0.5, 175, 0.09)), (0.45, 0.8, boom(0.5, 50, 1600, 0.06, 0, 0)), (0.6, 0.35, hum(1.1, 74) * curve(1.1, [(0, 0), (0.2, 1), (1, 0)])), (0.65, 0.5, chime(0.8, (392, 587), 0.11))), 0.6, 0.12, 2400, 0.25)


@sound('built-zerg', level=-15)
def built_zerg(_, take):
    return echo_room(mix(splat(0.8, 2.3, 40), (0.05, 1, gasp(1.3, 46)), (0.35, 0.8, bubbles(1.1, 40, 90, 420, 1.5, 0.07)), (0.5, 0.7, tone(0.2, 48) * decay(0.2, 0.01, 0.05)), (0.75, 0.7, tone(0.2, 48) * decay(0.2, 0.01, 0.05))), 0.6, 0.12, 1500, 0.25)


@sound('trained', 'hatched', level=-19)
def trained(i, take):
    if i == 1:
        return mix(splat(0.35, 1.2, 14), (0.08, 0.6, bubbles(0.4, 16, 300, 1200, 1.7)))
    return mix((0, 0.8, high(noise(0.3), 2400) * decay(0.3, 0.01, 0.06)), (0.05, 0.6, servo(0.35, 150, 300)), (0.38, 0.8, clank(0.25, 280, 0.04)))


@sound('learned', 'learned-zerg', level=-17)
def learned(i, take):
    if i == 1:
        return echo_room(mix(gasp(0.9, 78), (0.1, 0.8, bubbles(0.9, 30, 180, 900, 1.9, 0.05)), (0.3, 0.5, tone(0.9, curve(0.9, [(0, 130), (1, 262)])) * curve(0.9, [(0, 0), (0.6, 1), (1, 0)]))), 0.7, 0.14, 1900, 0.3)
    return echo_room(chime(1.2, (523, 659, 784, 1047), 0.09, 0.14), 0.6, 0.12, 4500, 0.25)


@sound('lower', 'raise', level=-18)
def lower(i, take):
    return mix(servo(0.5, 170 - 70 * i, 90 + 90 * i), (0.45, 0.9, clank(0.3, 150, 0.06)))


@sound('salvage', level=-17)
def salvage(_, take):
    return mix(servo(0.8, 260, 70), (0.2, 0.5, clank(0.4, 300, 0.06)), (0.55, 0.5, clank(0.4, 220, 0.06)), (0.8, 0.8, chime(0.5, (784, 1047), 0.07, 0.07)))


@sound('select-steel', 'select-tech', 'select-flesh', level=-22, takes=2)
def select_structure(i, take):
    if i == 2:
        return mix(gasp(0.6, 58 + 16 * take), (0.05, 0.8, bubbles(0.6, 16, 110, 480, 1.5, 0.05)))
    if i == 1:
        return mix(hum(0.6, 98 + 12 * take, 9) * curve(0.6, [(0, 0), (0.1, 0.6), (1, 0)]), (0.03, 0.8, chime(0.4, (880, 1175 + 143 * take), 0.06, 0.05)))
    return mix(hum(0.6, 66 + 8 * take) * curve(0.6, [(0, 0), (0.1, 0.8), (1, 0)]), (0, 0.6, clank(0.3, 190 + 40 * take, 0.04)))


# ---- Interface -------------------------------------------------------------------------------------------------------
@sound('click', level=-24)
def click(_, take):
    return mix(band(noise(0.03), 1800, 5200) * decay(0.03, 0.0005, 0.004), (0, 0.7, tone(0.04, 1250) * decay(0.04, 0.0008, 0.008)))


@sound('hover', level=-32)
def hover(_, take):
    return tone(0.04, 1500) * decay(0.04, 0.002, 0.007)


@sound('confirm', level=-19)
def confirm(_, take):
    return echo_room(chime(0.5, (587, 880), 0.06, 0.07), 0.3, 0.06, 5000, 0.2)


@sound('refuse', level=-20)
def refuse(_, take):
    return mix(*[(at, 1, low(tone(0.09, 138, 'square'), 900) * decay(0.09, 0.002, 0.035)) for at in (0, 0.1)])


@sound('group', level=-24)
def group(_, take):
    return mix((0, 1, tone(0.04, 980, 'triangle') * decay(0.04, 0.001, 0.01)), (0.045, 1, tone(0.05, 1470, 'triangle') * decay(0.05, 0.001, 0.014)))


@sound('camera', level=-24)
def camera(_, take):
    return mix(band(noise(0.04), 2500, 7000) * decay(0.04, 0.001, 0.006), (0.05, 1, band(noise(0.05), 1400, 4200) * decay(0.05, 0.001, 0.009)), (0.05, 0.4, tone(0.09, 1760) * decay(0.09, 0.002, 0.02)))


@sound('order', level=-28)
def order(_, take):
    return tone(0.06, curve(0.06, [(0, 620), (1, 840)])) * decay(0.06, 0.002, 0.014)


@sound('order-attack', level=-26)
def order_attack(_, take):
    return low(tone(0.08, curve(0.08, [(0, 520), (1, 330)]), 'triangle'), 2600) * decay(0.08, 0.002, 0.02)


@sound('alarm', level=-17)
def alarm(_, take):
    return echo_room(mix(*[(at, 1, low(tone(0.16, f, 'square'), 2200) * decay(0.16, 0.004, 0.06)) for at, f in ((0, 740), (0.15, 554), (0.42, 740), (0.57, 554))]), 0.4, 0.08, 3000, 0.2)


@sound('alarm-zerg', level=-16)
def alarm_zerg(_, take):
    s = 1.0
    f = curve(s, [(0, 260), (0.3, 610), (1, 330)], 0) * (1 + 0.03 * tone(s, 23))
    return echo_room(band(tone(s, f, 'saw') * (0.6 + 0.4 * tone(s, f / 2, 'square')), 300, 3600) * curve(s, [(0, 0), (0.1, 1), (0.6, 0.8), (1, 0)]), 0.6, 0.12, 2500, 0.3)


def main():
    clips = {}
    for name, (make, i, take, level) in SOUNDS.items():
        seed(zlib.crc32(name.encode()))
        clips[name] = finish(make(i, take), level)
        if len(sys.argv) > 1:
            wavfile.write(f'{sys.argv[1]}/{name}.wav', RATE, (clips[name] * 32767).astype(np.int16))
    places = write_sprite(clips, ROOT / 'public/audio/effects.mp3', '80k')
    save_manifest('effects', places)
    print(len(clips), 'sounds,', round(sum(len(x) for x in clips.values()) / RATE), 'seconds')


if __name__ == '__main__':
    main()
