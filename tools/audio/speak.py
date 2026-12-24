"""Speak every line in lines.json with the open-weight Kokoro voices (Apache 2.0) and keep the raw recordings.

    python speak.py <folder with kokoro-v1.0.onnx and voices-v1.0.bin> <folder for the raw recordings>

Only lines that are new or changed are spoken again. voices.py turns the raw recordings into the game's files.
"""
import hashlib
import json
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).parent


def key(cast, text):
    return hashlib.sha1(f"{cast['voice']}|{cast['speed']}|{cast['pitch']}|{text}".encode()).hexdigest()[:16]


def main(model, raw):
    import onnxruntime as ort
    from kokoro_onnx import Kokoro
    raw = pathlib.Path(raw)
    raw.mkdir(parents=True, exist_ok=True)
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    session = ort.InferenceSession(f'{model}/kokoro-v1.0.onnx', options, providers=['CPUExecutionProvider'])
    kokoro = Kokoro.from_session(session, f'{model}/voices-v1.0.bin')
    script = json.loads((HERE / 'lines.json').read_text())
    for group in script.values():
        for cast in group.values():
            for lines in cast['lines'].values():
                for text in lines:
                    out = raw / f'{key(cast, text)}.npy'
                    if out.exists():
                        continue
                    # The pitch is shifted by playing faster or slower, so speak at the opposite pace here
                    speed = max(0.5, min(2.0, cast['speed'] / cast['pitch']))
                    sound, rate = kokoro.create(text, voice=cast['voice'], speed=speed, lang='en-gb' if cast['voice'][0] == 'b' else 'en-us')
                    assert rate == 24000
                    np.save(out, sound.astype(np.float32))
                    print(cast.get('name', cast['voice']), text, round(len(sound) / rate, 2), flush=True)


if __name__ == '__main__':
    main(*sys.argv[1:3])
