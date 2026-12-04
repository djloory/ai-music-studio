"""Songs above BIG_SOURCE_BYTES are written by ffmpeg from the file (never loaded into memory)."""
import shutil

import numpy as np
import pytest
import soundfile as sf

from services import master_export as me


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="ffmpeg not installed")
def test_big_source_is_written_from_the_file(tmp_path, monkeypatch):
    monkeypatch.setattr(me, "BIG_SOURCE_BYTES", 1000)               # treat the small test file as "big"
    sr = 44100
    t = np.arange(sr * 2) / sr
    data = np.stack([0.5 * np.sin(2 * np.pi * 440 * t), 0.25 * np.sin(2 * np.pi * 660 * t)], axis=1).astype(np.float32)
    src = tmp_path / "in.wav"
    sf.write(str(src), data, sr, subtype="FLOAT")
    res = me.export(str(src), str(tmp_path / "out"), "song",
                    [{"format": "wav", "bits": 16, "sampleRate": 48000}, {"format": "flac", "bits": 24}, {"format": "mp3", "kbps": 192}],
                    dither=True)
    assert all("error" not in r for r in res), res
    wav, rate = sf.read(res[0]["path"], dtype="float32")
    assert rate == 48000 and abs(len(wav) - 96000) < 200
    assert 0.45 < np.abs(wav[:, 0]).max() < 0.55 and 0.2 < np.abs(wav[:, 1]).max() < 0.3
    flac, r2 = sf.read(res[1]["path"], dtype="float32")
    assert r2 == 44100 and len(flac) == len(data) and np.abs(flac - data).max() < 1e-4
    assert sf.info(res[2]["path"]).duration > 1.9
