import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { build } from "esbuild";
import { createRequire } from "node:module";
// Exercise the exact player evaluator against actual Python edit operations.
const bundle = await build({
  entryPoints: ["workbench/editor/composition.tsx"],
  write: false,
  bundle: true,
  platform: "node",
  packages: "external",
  format: "cjs",
  jsx: "automatic",
});
const mod = { exports: {} };
new Function("require", "module", "exports", bundle.outputFiles[0].text)(
  createRequire(import.meta.url),
  mod,
  mod.exports,
);
const { value } = mod.exports;
const rows = JSON.parse(
  execFileSync(
    ".venv/bin/python",
    [
      "-c",
      `
from tools.edit import operation
import json,copy
rows=[]
for at in [25,50,75]:
 for op in ['split','trim']:
  c=dict(id='a',kind='text',offset=0,start=0,duration=101,keyframes={k:[dict(frame=0,value=0.1),dict(frame=100,value=v)] for k,v in [('x',100),('scale',3),('volume',1),('opacity',1),('strength',1)]})
  c['keyframes']['x'][0]['value']=0
  t=dict(clips=[copy.deepcopy(c)],tracks=[])
  operation(t,dict(op=op,id='a',start=at,frame=at),True)
  rows.append([c,t['clips']])
print(json.dumps(rows))`,
    ],
    { encoding: "utf8" },
  ),
);
let count = 0;
for (const ease of ["linear", "in", "out", "smooth", "bezier", "spring"])
  for (const [src, clips] of rows) {
    src.ease = ease;
    if (ease === "in") assert.equal(value(src, "x", 50), 12.5);
    for (const clip of clips) {
      clip.ease = ease;
      for (let f = 0; f < clip.duration; f++)
        for (const key of Object.keys(src.keyframes)) {
          assert.ok(
            Math.abs(value(src, key, clip.start + f) - value(clip, key, f)) <
              1e-4,
            `${ease} ${key} ${f}`,
          );
          count++;
        }
    }
  }
console.log({ count });
const { volumeAt } = mod.exports;
let gainChecks = 0;
for (const ease of ["linear", "in", "out", "smooth", "bezier", "spring"]) {
  const clip = { ...rows[0][0], ease, fadeIn: 30, fadeOut: 30 };
  const changed = {
    ...clip,
    gainRanges: [
      { start: 8, end: 40, gain: 0.5 },
      { start: 40, end: 89, gain: 0 },
    ],
  };
  for (let f = 0; f < clip.duration; f++) {
    const original =
      value(clip, "volume", f, 1) *
      Math.min(1, f / 30, (clip.duration - f) / 30);
    assert.equal(
      volumeAt(changed, f),
      original * (f < 8 || f >= 89 ? 1 : f < 40 ? 0.5 : 0),
    );
    gainChecks++;
  }
}
console.log({ gainChecks });
