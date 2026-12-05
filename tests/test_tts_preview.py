import shutil

import pytest

from tools import tts_preview as tp

LOG = """[Parsed_loudnorm_0 @ 0x1]
{
	"input_i" : "-23.41",
	"input_tp" : "-6.02",
	"input_lra" : "4.10",
	"input_thresh" : "-33.80",
	"output_i" : "-16.02",
	"target_offset" : "0.02"
}
"""


def test_parse_loudnorm_reads_last_json_block():
    m = tp.parse_loudnorm("noise\n" + LOG)
    assert m["input_i"] == "-23.41" and m["target_offset"] == "0.02"


def test_parse_loudnorm_missing_raises():
    with pytest.raises(ValueError):
        tp.parse_loudnorm("no json here")


def test_second_pass_filter_uses_measured_values():
    f = tp.second_pass_filter(tp.parse_loudnorm(LOG), lufs=-16, tp_max=-1.5)
    assert "measured_I=-23.41" in f and "measured_TP=-6.02" in f and "linear=true" in f and "I=-16" in f


@pytest.mark.skipif(shutil.which("say") is None, reason="需要 macOS say")
def test_make_voice_end_to_end(tmp_path):
    txt = tmp_path / "s.txt"
    txt.write_text("测试一下。", encoding="utf-8")
    res = tp.make_voice(txt, tmp_path / "v.wav", voice="Tingting", rate=200)
    assert res.final_status() == "pass"
    assert res.metrics["sampleRate"] == 48000 and res.metrics["channels"] == 2
    assert abs(res.metrics["lufsAfter"] + 16) < 1.5
