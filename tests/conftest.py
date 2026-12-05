import json
from pathlib import Path

import pytest


@pytest.fixture
def tokens_dict():
    return {
        "id": "TOKENS-TEST", "version": "0.0.1", "status": "experimental",
        "canvas": {"width": 1080, "height": 1920, "fps": 30},
        "safeArea": {"top": 220, "bottom": 420, "left": 72, "right": 72,
                     "captionBand": {"top": 1380, "bottom": 1560}},
        "typography": {
            "families": {"sans": {"name": "Test Sans", "license": "OFL-1.1", "fallback": [],
                                  "files": [{"weight": 400, "path": "font400.otf"},
                                            {"weight": 900, "path": "font900.otf"}]}},
            "scale": {"caption": 52, "body": 64, "title": 112, "display": 360},
            "minSize": 44, "lineHeight": {"tight": 1.1, "normal": 1.45},
        },
        "color": {"palette": {"ink": "#0E1116", "paper": "#F4EFE6", "accent": "#E4472B"},
                  "scope": {"palette": "typography+graphics+background", "photos": "natural"}},
        "spacing": [8, 16, 24, 40],
        "motion": {"durations": {"fast": 0.25, "base": 0.5},
                   "eases": {"enter": "power3.out", "move": "power2.inOut"}},
    }


@pytest.fixture
def tokens_file(tmp_path, tokens_dict):
    for f in ("font400.otf", "font900.otf"):
        (tmp_path / f).write_bytes(b"FAKEFONT" + f.encode())
    p = tmp_path / "tokens.json"
    p.write_text(json.dumps(tokens_dict), encoding="utf-8")
    return p
