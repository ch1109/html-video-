import json, sys, time
from scenedetect import open_video, SceneManager, ContentDetector, AdaptiveDetector, HistogramDetector, HashDetector
src, truth_path, out = sys.argv[1:4]
truth = [s["start"] for s in json.load(open(truth_path))["shots"][1:]]
fps = 23.0
def match(cuts, ref, tol=2 / fps):
    used, tp = set(), 0
    for c in cuts:
        j = min((i for i in range(len(ref)) if i not in used), key=lambda i: abs(ref[i] - c), default=None)
        if j is not None and abs(ref[j] - c) <= tol + 1e-6:
            used.add(j); tp += 1
    return tp, [r for i, r in enumerate(ref) if i not in used]
res = {}
for name, det in (("content27", ContentDetector()), ("content15", ContentDetector(threshold=15)), ("content10", ContentDetector(threshold=10)),
                  ("adaptive2", AdaptiveDetector(adaptive_threshold=2.0)), ("histogram", HistogramDetector()), ("hash", HashDetector())):
    t0 = time.monotonic(); v = open_video(src); sm = SceneManager(); sm.add_detector(det); sm.detect_scenes(v)
    cuts = [round(s[0].get_seconds(), 3) for s in sm.get_scene_list()[1:]]
    tp, missed = match(cuts, truth)
    res[name] = {"sec": round(time.monotonic() - t0, 1), "n": len(cuts), "agree": tp, "onlySD": len(cuts) - tp, "onlyHF": len(missed),
                 "cuts": cuts, "missedHF": missed}
    print(name, {k: res[name][k] for k in ("sec", "n", "agree", "onlySD", "onlyHF")})
json.dump(res, open(out, "w"), indent=1)
