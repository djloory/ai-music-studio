from services import acecpp


def test_cover_params_close_uses_nofsq_in_documented_range():
    assert acecpp.cover_params(1.0) == ("cover-nofsq", 0.5)
    assert acecpp.cover_params(0.6) == ("cover-nofsq", 0.2)
    t, s = acecpp.cover_params(0.8)
    assert t == "cover-nofsq" and 0.2 <= s <= 0.5


def test_cover_params_free_uses_cover_and_grows_with_closeness():
    assert acecpp.cover_params(0.1)[0] == "cover"
    assert acecpp.cover_params(0.1)[1] < acecpp.cover_params(0.5)[1] <= 0.64


def test_multipart_has_every_part_and_the_audio_bytes():
    body, ctype = acecpp.encode_multipart([("request", "request.json", b"{}", "application/json"),
                                           ("audio", "a.wav", b"RIFFdata", "application/octet-stream")])
    boundary = ctype.split("boundary=")[1].encode()
    assert body.count(b"--" + boundary) == 3          # two parts and the closing line
    assert b'name="request"' in body and b'name="audio"' in body and b"RIFFdata" in body
    assert body.endswith(b"--" + boundary + b"--\r\n")


def test_remix_cap_by_graphics_memory():
    from services.acecpp import remix_cap_seconds
    assert remix_cap_seconds(4) == 30
    assert remix_cap_seconds(8) == 90
    assert remix_cap_seconds(24) == 600
    assert remix_cap_seconds(0) == 90


def test_long_remix_is_split_and_joined():
    import io
    import wave
    import numpy as np
    from services.acecpp import remix_pieces, join_wavs
    assert remix_pieces(25, 30) == [(0.0, 25)]
    pieces = remix_pieces(480, 60)
    assert pieces[0] == (0.0, 60) and len(pieces) > 8
    assert abs(sum(l for _, l in pieces) - 10 * (len(pieces) - 1) - 480) < 0.01      # overlaps of 2 s: the pieces cover the song
    for (s1, l1), (s2, _) in zip(pieces, pieces[1:]):
        assert abs((s1 + l1) - s2 - 10) < 0.01

    def wav(sec, val):
        b = io.BytesIO()
        with wave.open(b, "wb") as w:
            w.setnchannels(2); w.setsampwidth(2); w.setframerate(1000)
            w.writeframes(np.full((sec * 1000, 2), val, dtype=np.int16).tobytes())
        return b.getvalue()
    out = join_wavs([wav(20, 1000), wav(20, 1000)], overlap=10, fade=2)
    with wave.open(io.BytesIO(out)) as w:
        assert w.getnframes() == 30000                              # 20 s + 20 s sharing 10 s = 30 s
        data = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16)
        assert abs(int(data.min()) - 1000) < 30 and abs(int(data.max()) - 1000) < 30   # linear fade of equal signals: no dip
