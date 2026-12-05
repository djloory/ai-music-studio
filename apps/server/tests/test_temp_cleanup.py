import os, time
from pathlib import Path

from services import library


def test_cleanup_removes_only_old_duplicates(tmp_path, monkeypatch):
    lib = tmp_path / "lib"
    monkeypatch.setenv("AMS_LIBRARY_DIR", str(lib))
    src = tmp_path / "song.wav"
    src.write_bytes(b"x" * 1000)
    library.add_track(str(src), {"title": "t"})
    temp = tmp_path / "tmp"
    (temp / "ams_music").mkdir(parents=True)
    dup = temp / "ams_music" / "a.wav"; dup.write_bytes(b"x" * 1000)       # identical content: duplicate
    other = temp / "ams_music" / "b.wav"; other.write_bytes(b"y" * 999)    # not in library: stays
    same_size = temp / "ams_music" / "d.wav"; same_size.write_bytes(b"z" * 1000)   # same size, other content: stays
    young = temp / "ams_music" / "c.wav"; young.write_bytes(b"x" * 1000)   # too young: stays
    unrelated = temp / "other.wav"; unrelated.write_bytes(b"y" * 1000)     # not ours: stays
    old = time.time() - 3 * 86400
    for f in (dup, other, unrelated, same_size):
        os.utime(f, (old, old))
    assert library.cleanup_temp_duplicates(temp_root=str(temp)) == 1
    assert not dup.exists() and other.exists() and young.exists() and unrelated.exists() and same_size.exists()
