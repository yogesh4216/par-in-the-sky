"""Speaks the lines in words.json. Needs `pip install kokoro-onnx`, ffmpeg, and the two model files of
https://github.com/thewh1teagle/kokoro-onnx (kokoro-v1.0.onnx, voices-v1.0.bin) in the folder $KOKORO."""
import json
import os
import subprocess
from pathlib import Path

import numpy as np
from kokoro_onnx import Kokoro

here = Path(__file__).parent
models = Path(os.environ.get('KOKORO', '.'))
out = Path(os.environ.get('FILM_OUT', here / 'out')) / 'voice'
out.mkdir(parents=True, exist_ok=True)
kokoro = Kokoro(str(models / 'kokoro-v1.0.onnx'), str(models / 'voices-v1.0.bin'))
lengths = {}
for scene, lines in json.loads((here / 'words.json').read_text()).items():
    for i, line in enumerate(lines):
        sound, rate = kokoro.create(line, voice='af_heart', speed=1.0, lang='en-us')
        loud = np.where(np.abs(sound) > 0.01)[0]
        sound = sound[max(0, loud[0] - 600):loud[-1] + 2400]
        lengths[f'{scene}-{i}'] = round(len(sound) / rate, 2)
        raw = ['-f', 'f32le', '-ac', '1']
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *raw, '-ar', str(rate), '-i', '-', *raw, '-ar', '48000', str(out / f'{scene}-{i}.f32')], input=sound.astype(np.float32).tobytes(), check=True)
(here / 'lengths.json').write_text(json.dumps(lengths, indent=1))
print(round(sum(lengths.values()), 1), 'seconds of talk')
