import json, sys, time
import numpy as np, librosa
path = sys.argv[1]
t0 = time.monotonic()
y, sr = librosa.load(path, sr=22050, mono=True)
tempo, beats = librosa.beat.beat_track(y=y, sr=sr, units="time")
t_beat = time.monotonic() - t0
grid = np.round(beats / 0.5) * 0.5
err = np.abs(beats - grid)
# 段落结构：色度 + 递归矩阵聚类为 4 段
chroma = librosa.feature.chroma_cqt(y=y, sr=sr)
bounds = librosa.segment.agglomerative(chroma, 4)
seg_t = librosa.frames_to_time(bounds, sr=sr)
print(json.dumps({"bpm": float(np.atleast_1d(tempo)[0]), "beats": len(beats), "first": [round(float(b), 3) for b in beats[:6]],
                  "gridErrMeanMs": round(float(err.mean() * 1000), 1), "gridErrMaxMs": round(float(err.max() * 1000), 1),
                  "beatSec": round(t_beat, 2), "segmentsSec": [round(float(x), 2) for x in seg_t], "totalSec": round(time.monotonic() - t0, 2)}, ensure_ascii=False))
