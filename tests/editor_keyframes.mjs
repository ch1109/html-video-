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
if (process.argv[2] === "--sample") {
  const clip = JSON.parse(process.argv[3]);
  console.log(JSON.stringify(Array.from({length:clip.duration}, (_,i) => value(clip,"x",i))));
  process.exit(0);
}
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

// Use the service's real serialized ranges, including clipped ramp anchors.
const ramps = JSON.parse(execFileSync('.venv/bin/python', ['-c', `
import copy,json
from tools.edit import operation, gain_at
c=dict(id='a', kind='audio', offset=0, start=10, duration=90, volume=0.8, fadeIn=5, fadeOut=5)
t=dict(clips=[c], tracks=[])
def apply(op, **args): operation(t, dict(op=op,id='a',**args), True)
apply('rangeGain', start=30, end=60, gain=0.5, rampFrames=3)
original=copy.deepcopy(c)
apply('rangeGain', start=32, end=39, gain=0, rampFrames=3)
changed=copy.deepcopy(c)
apply('trim', start=31, end=60)
apply('split', frame=58, newId='b')
print(json.dumps([original,changed,t['clips'],[gain_at(changed,f) for f in range(90)]]))
`], {encoding:'utf8'}));
const [original, changed, parts, expected] = ramps;
const {gainAt} = mod.exports;
for (let f = 0; f < 90; f++) {
  const factor = f < 20 || f >= 50 ? 1 : 0.5 + Math.max(0, 23-f, f-46) / 8;
  assert.equal(gainAt(original, f), factor);
  assert.equal(volumeAt(original, f), 0.8 * Math.min(1, f/5, (90-f)/5) * factor);
  assert.equal(gainAt(changed, f), expected[f]);
  if (f < 22 || f >= 29) assert.equal(expected[f], factor);
}
for (const part of parts)
  for (let f = 0; f < part.duration; f++)
    assert.equal(gainAt(part, f), expected[part.start - 10 + f]);
console.log('ramp: 90 frames, overlay, trim and split matched');

const [baseVisual, editedVisual, cutVisual] = JSON.parse(execFileSync('.venv/bin/python', ['-c', `
import copy,json
from tools.edit import operation
c=dict(id='a',kind='shape',offset=0,start=11,duration=101,
       keyframes={k:[dict(frame=0,value=0.2),dict(frame=100,value=v)] for k,v in [('x',100),('y',-75),('opacity',1),('scale',3)]})
t=dict(clips=[c],tracks=[])
base=copy.deepcopy(c)
operation(t,dict(op='rangeVisual',id='a',start=30,end=62,values=dict(x=16,y=20,opacity=0,scale=1.5)),True)
operation(t,dict(op='rangeVisual',id='a',start=39,end=45,values=dict(x=None)),True)
edited=copy.deepcopy(c)
operation(t,dict(op='trim',id='a',start=14,end=110),True)
operation(t,dict(op='split',id='a',frame=46,newId='b'),True)
print(json.dumps([base,edited,t['clips']]))
`], {encoding:'utf8'}));
for (const ease of ['linear','smooth','bezier','spring','in','out']) {
  for (const clip of [baseVisual,editedVisual,...cutVisual]) Object.assign(clip,{ease,curve:[0.5,0.8,0.25,1]});
  for (const clip of [editedVisual,...cutVisual]) for (let f=0; f<clip.duration; f++) {
    const n = f+clip.start;
    for (const [key,replacement] of Object.entries({x:16,y:20,opacity:0,scale:1.5})) {
      const inside = n>=30 && n<62 && !(key==='x' && n>=39 && n<45);
      assert.equal(value(clip,key,f),inside ? replacement : value(baseVisual,key,n-11));
    }
  }
}
console.log('rangeVisual: 6 curves, 4 properties, partial restore, trim and split matched');
