"""팟캐스트 대본을 읽어 MP3로 만든다. 사용법: python scripts/podcast.py 모델폴더 대본.txt 결과.mp3

준비: pip install sherpa-onnx numpy, ffmpeg, 그리고 sherpa-onnx 릴리스(tts-models)의
sherpa-onnx-supertonic-3-tts-int8-2026-05-11 (MIT 라이선스).
괄호 안 감정은 Google AI Studio용이며 이 음성 모델은 쓰지 않는다.
"""
import re
import subprocess
import sys

import numpy as np
import sherpa_onnx

VOICES = {'1': 1, '2': 6}
LINE = re.compile(r'Speaker ([12]): \([^)]+\) (.+)')
LATIN = re.compile(r"[A-Za-z](?:[A-Za-z0-9',.?! -]*[A-Za-z0-9.?!])?")


def load(folder):
    s = sherpa_onnx.OfflineTtsSupertonicModelConfig(
        duration_predictor=f'{folder}/duration_predictor.int8.onnx', text_encoder=f'{folder}/text_encoder.int8.onnx',
        vector_estimator=f'{folder}/vector_estimator.int8.onnx', vocoder=f'{folder}/vocoder.int8.onnx',
        tts_json=f'{folder}/tts.json', unicode_indexer=f'{folder}/unicode_indexer.bin', voice_style=f'{folder}/voice.bin')
    return sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(
        model=sherpa_onnx.OfflineTtsModelConfig(supertonic=s, num_threads=4)))


def split(text):
    """한국어 문장 속 영어는 따로 떼어 영어 발음으로 읽는다."""
    text = re.sub(r'["“”]', '', text)
    if not re.search('[가-힣]', text):
        return [('en', text)]
    parts, at = [], 0
    for m in LATIN.finditer(text):
        parts += [('ko', text[at:m.start()]), ('en', m[0])]
        at = m.end()
    parts.append(('ko', text[at:]))
    return [(lang, t.strip()) for lang, t in parts if re.search(r'\w', t)]


def trim(x, rate):
    loud = np.flatnonzero(np.abs(x) > 0.01)
    if not len(loud):
        raise ValueError('소리가 없는 구간')
    return x[max(0, loud[0] - rate // 50):loud[-1] + rate // 16]


def main(folder, source, target):
    tts, rate, out = load(folder), None, []
    for n, raw in enumerate(open(source, encoding='utf-8').read().splitlines(), 1):
        m = LINE.fullmatch(raw)
        if not m:
            raise SystemExit(f'{n}번째 줄 형식이 틀렸습니다: {raw}')
        for lang, text in split(m[2]):
            g = sherpa_onnx.GenerationConfig()
            g.sid, g.num_steps, g.speed = VOICES[m[1]], 12, 0.95 if lang == 'en' else 1.1
            g.extra['lang'] = lang
            audio = tts.generate(text, g)
            rate = audio.sample_rate
            out += [trim(np.asarray(audio.samples), rate), np.zeros(rate // 20)]
        out.append(np.zeros(int(rate * 0.45)))
    pcm = np.concatenate(out).astype(np.float32).tobytes()
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(rate), '-ac', '1', '-i', '-',
                    '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '44100', '-b:a', '64k', target], input=pcm, check=True)


main(*sys.argv[1:])
