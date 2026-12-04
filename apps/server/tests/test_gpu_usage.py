import json

from services import gpu_usage


def test_nvidia_line():
    got = gpu_usage.parse_nvidia("23, 1946, 4096\n")
    assert got == {"gpu_percent": 23.0, "vram_used_gb": 1.9, "vram_total_gb": 4.0}
    assert gpu_usage.parse_nvidia("") is None
    assert gpu_usage.parse_nvidia("No devices were found") is None


def test_windows_counters_busiest_engine_and_memory():
    text = json.dumps({
        "e": [
            {"InstanceName": "pid_1_luid_0x0_phys_0_eng_0_engtype_3D", "CookedValue": 12.0},
            {"InstanceName": "pid_2_luid_0x0_phys_0_eng_0_engtype_3D", "CookedValue": 8.0},
            {"InstanceName": "pid_2_luid_0x0_phys_0_eng_1_engtype_Compute_0", "CookedValue": 61.5},
            {"InstanceName": "pid_2_luid_0x0_phys_0_eng_2_engtype_Copy", "CookedValue": 3.0},
        ],
        "m": [{"InstanceName": "luid_0x0_phys_0", "CookedValue": 2.0 * 1024**3}],
    })
    got = gpu_usage.parse_counters(text)
    assert got == {"gpu_percent": 61.5, "vram_used_gb": 2.0, "vram_total_gb": None}


def test_windows_counters_single_rows_garbage_and_cap():
    one = json.dumps({"e": {"InstanceName": "x_engtype_3D", "CookedValue": 150}, "m": []})
    assert gpu_usage.parse_counters(one)["gpu_percent"] == 100.0
    assert gpu_usage.parse_counters("not json") is None
    assert gpu_usage.parse_counters(json.dumps({"e": [], "m": []})) is None
    assert gpu_usage.parse_counters(json.dumps([1, 2])) is None


def test_sample_never_raises(monkeypatch):
    monkeypatch.setattr(gpu_usage, "_measure", lambda: (_ for _ in ()).throw(RuntimeError("boom")))
    gpu_usage._CACHE.update(at=0.0, value=None, busy=False)
    assert gpu_usage.sample() in (None, {})
