"""Pack masters/*.flac into the one file the game loads.

The masters are the recipes of effects.py after a round of editing by ear, so they are the originals now:
run effects.py only to try out a new sound, then edit it and put it here.
"""
import subprocess

import numpy as np

from dsp import RATE, ROOT, save_manifest, write_sprite


def main():
    clips = {}
    for path in sorted((ROOT / 'tools/audio/masters').glob('*.flac')):
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-'], capture_output=True, check=True).stdout
        clips[path.stem] = np.frombuffer(raw, '<f4').astype(float)
    save_manifest('effects', write_sprite(clips, ROOT / 'public/audio/effects.mp3', '96k'))
    print(len(clips), 'sounds')


if __name__ == '__main__':
    main()
