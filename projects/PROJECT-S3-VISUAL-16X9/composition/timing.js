/* 自动生成：tools/emit_timing.py ← plan/storyboard.json + plan/audio-timestamps.json。禁止手改。 */
window.TIMING = Object.freeze({
  "fps": 30,
  "audioOffsetFrames": 0,
  "totalFrames": 600,
  "scenes": {
    "SC01": [
      0,
      120
    ],
    "SC02": [
      120,
      240
    ],
    "SC03": [
      240,
      360
    ],
    "SC04": [
      360,
      480
    ],
    "SC05": [
      480,
      600
    ]
  },
  "shots": {
    "S001": [
      0,
      120
    ],
    "S002": [
      120,
      240
    ],
    "S003": [
      240,
      360
    ],
    "S004": [
      360,
      480
    ],
    "S005": [
      480,
      600
    ]
  },
  "cues": {
    "wake-title": 15,
    "prism-lock": 60,
    "vernier-expand": 120,
    "beat-step-1": 180,
    "dual-split": 240,
    "phase-shift": 300,
    "resonance-lock": 360,
    "peak-pulse": 420,
    "final-crosshair": 480
  },
  "labelHolds": [
    {
      "cue": "wake-title",
      "shotId": "S001",
      "selector": "#hero-title",
      "startFrame": 15,
      "untilFrame": 120,
      "revealSec": 0.0,
      "holdSec": 3.5,
      "minSec": 1.5
    },
    {
      "cue": "vernier-expand",
      "shotId": "S002",
      "selector": "#act2-title",
      "startFrame": 120,
      "untilFrame": 240,
      "revealSec": 0.0,
      "holdSec": 4.0,
      "minSec": 1.5
    },
    {
      "cue": "dual-split",
      "shotId": "S003",
      "selector": "#act3-title",
      "startFrame": 240,
      "untilFrame": 360,
      "revealSec": 0.0,
      "holdSec": 4.0,
      "minSec": 1.5
    },
    {
      "cue": "resonance-lock",
      "shotId": "S004",
      "selector": "#act4-title",
      "startFrame": 360,
      "untilFrame": 480,
      "revealSec": 0.0,
      "holdSec": 4.0,
      "minSec": 1.5
    },
    {
      "cue": "final-crosshair",
      "shotId": "S005",
      "selector": "#act5-title",
      "startFrame": 480,
      "untilFrame": 600,
      "revealSec": 0.0,
      "holdSec": 4.0,
      "minSec": 1.8
    }
  ],
  "captions": [],
  "captionMaxChars": null,
  "tokens": [],
  "timingDriver": "music",
  "beats": [
    {
      "frame": 0,
      "kind": "bar",
      "bar": 1,
      "beat": 1
    },
    {
      "frame": 15,
      "kind": "beat",
      "bar": 1,
      "beat": 2
    },
    {
      "frame": 30,
      "kind": "beat",
      "bar": 1,
      "beat": 3
    },
    {
      "frame": 45,
      "kind": "beat",
      "bar": 1,
      "beat": 4
    },
    {
      "frame": 60,
      "kind": "bar",
      "bar": 2,
      "beat": 1
    },
    {
      "frame": 120,
      "kind": "bar",
      "bar": 3,
      "beat": 1
    },
    {
      "frame": 180,
      "kind": "bar",
      "bar": 4,
      "beat": 1
    },
    {
      "frame": 240,
      "kind": "bar",
      "bar": 5,
      "beat": 1
    },
    {
      "frame": 300,
      "kind": "bar",
      "bar": 6,
      "beat": 1
    },
    {
      "frame": 360,
      "kind": "bar",
      "bar": 7,
      "beat": 1
    },
    {
      "frame": 420,
      "kind": "bar",
      "bar": 8,
      "beat": 1
    },
    {
      "frame": 480,
      "kind": "bar",
      "bar": 9,
      "beat": 1
    },
    {
      "frame": 540,
      "kind": "bar",
      "bar": 10,
      "beat": 1
    }
  ]
});
