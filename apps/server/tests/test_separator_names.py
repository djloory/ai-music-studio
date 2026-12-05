"""The separator worker names the stems by the LAST (...) of an output file name (Lead + Backing splits a "(Vocals)" file again)."""
import re


def tag_of(name: str) -> str:
    tags = re.findall(r"\(([^()]+)\)", name.lower())
    return tags[-1] if tags else ""


def test_last_tag_wins():
    assert tag_of("song_(Vocals)_UVR-MDX-NET-Inst_HQ_3_(Vocals)_UVR_MDXNET_KARA_2.wav") == "vocals"
    assert tag_of("song_(Vocals)_UVR-MDX-NET-Inst_HQ_3_(Instrumental)_UVR_MDXNET_KARA_2.wav") == "instrumental"
    assert tag_of("karaoke_in_(Instrumental)_UVR_MDXNET_KARA_2.wav") == "instrumental"
