"""离线作品包在系统 WebKit 里的真实播放核对（仅 macOS）。不改 Safari 设置，不代替 Safari 应用本身和真人听音。

用法：python -m tests.webkit_player [截图目录]
"""
import json
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from tests.safari_fixture import build_fixture


def play(binary, folder, audio_sec, left):
    folder.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        page = build_fixture(Path(tmp).resolve(), audio_sec)
        out = subprocess.run([binary, page, folder, str(left)], capture_output=True, text=True, check=True, timeout=60).stdout
    return {line.split(" ", 1)[0]: json.loads(line[line.index("{"):line.rindex("}") + 1])
            for line in out.splitlines() if "{" in line}


def check(s, audio_sec):
    assert s["loaded"]["res"] == "字体、图片、数据已载入" and s["loaded"]["button"] == "播放"
    assert 2 < s["playing3s"]["clock"] < 3.6 and "播放中 · 未静音" in s["playing3s"]["sound"]
    assert s["paused-a"]["clock"] == s["paused-b"]["clock"] and s["paused-b"]["button"] == "播放"
    assert s["seeked"]["clock"] == 8
    assert s["end"]["clock"] > 11.9 and s["end"]["button"] == "播放", (audio_sec, s["end"])
    assert 0 < s["replayed"]["clock"] < 2 and s["replayed"]["button"] == "暂停", (audio_sec, s["replayed"])


def main():
    with tempfile.TemporaryDirectory() as tmp:
        shots = Path(sys.argv[1] if len(sys.argv) > 1 else tmp).resolve()
        binary = Path(tmp) / "player"
        subprocess.run(["swiftc", "-O", str(Path(__file__).with_suffix(".swift")), "-o", str(binary)], check=True)
        cases = (12, 10)  # 与画面等长；比画面短 2 秒
        with ThreadPoolExecutor(2) as ex:
            for sec, states in zip(cases, ex.map(lambda n: play(binary, shots / f"audio-{n}", n, cases.index(n) * 660), cases)):
                check(states, sec)
                print(f"webkit audio {sec}s ok", states["end"])


if __name__ == "__main__":
    main()
