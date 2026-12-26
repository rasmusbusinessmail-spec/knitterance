"""How many words survive the chart? A speech recogniser that is told nothing writes down what it hears.

pip install sherpa-onnx numpy
Unpack sherpa-onnx-whisper-base.en.tar.bz2 from
https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models, then:
node tools/decode-all.js decoded && python tools/listen.py decoded sherpa-onnx-whisper-base.en
"""
import sys
from pathlib import Path
import numpy as np
import sherpa_onnx

folder, model = Path(sys.argv[1]), sys.argv[2]
whisper = sherpa_onnx.OfflineRecognizer.from_whisper(
    encoder=f"{model}/base.en-encoder.int8.onnx", decoder=f"{model}/base.en-decoder.int8.onnx",
    tokens=f"{model}/base.en-tokens.txt", num_threads=4)


def words(text):
    return "".join(c for c in text.lower() if c.isalnum() or c in " '").split()


def mistakes(want, got):  # word-level edit distance
    row = list(range(len(got) + 1))
    for i, a in enumerate(want, 1):
        before, row = row, [i]
        for j, b in enumerate(got, 1):
            row.append(min(before[j] + 1, row[-1] + 1, before[j - 1] + (a != b)))
    return row[-1]


wrong = total = 0
for i, line in enumerate((Path(__file__).parent / "sentences/words.txt").read_text().splitlines()):
    stream = whisper.create_stream()
    stream.accept_waveform(16000, np.fromfile(folder / f"{i}.f32", np.float32))
    whisper.decode_stream(stream)
    heard, want = words(stream.result.text), words(line)
    wrong += mistakes(want, heard)
    total += len(want)
    print(f"{line} | {stream.result.text.strip()}")
print(f"{total - wrong} of {total} words right after counting every mistake: {100 * (1 - wrong / total):.0f}%")
