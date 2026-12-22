import { useState } from "react";
import { Trash2 } from "lucide-react";
import type { Op } from "./api";
import type { Clip, Timeline } from "./composition";

const visual = (c: Clip) => !["audio", "pending"].includes(c.kind);
const FIELDS = [
  { key: "volume", label: "音量", max: 100, fits: (c: Clip) => ["audio", "video"].includes(c.kind) },
  { key: "opacity", label: "不透明度", max: 100, fits: visual },
  { key: "scale", label: "缩放", min: 1, max: 2000, fits: visual },
] as const;

function held(t: Timeline, c: Clip) {
  return !!(c.locked || t.tracks.find(tr => tr.id === c.track)?.locked);
}

/** Locked clips stay. Everything else goes in one batch, so one undo restores it. */
export function batchDelete(t: Timeline, clips: Clip[]): { ops: Op[]; note: string } {
  const free = clips.filter(c => !held(t, c) && !c.fieldLocks?.length);
  const kept = clips.length - free.length;
  return {
    ops: free.map(c => ({ op: "delete", id: c.id })),
    note: `删除 ${free.length} 个片段${kept ? ` · 保留 ${kept} 个锁定片段` : ""}`,
  };
}

export function BatchInspector({ t, clips, disabled, apply, remove }: {
  t: Timeline;
  clips: Clip[];
  disabled: boolean;
  apply: (ops: Op[], note: string) => void;
  remove: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const rows = FIELDS.map(f => {
    const fits = clips.filter(f.fits);
    // A constant would be hidden by existing curves or range values, so leave those clips alone.
    const open = fits.filter(c => !held(t, c) && !(f.key === "volume" && c.fieldLocks?.includes("volume")));
    const targets = open.filter(c => !c.keyframes?.[f.key]?.length && !c.visualRanges?.[f.key]?.length);
    const raw = values[f.key] ?? "";
    const n = Number(raw), min = "min" in f ? f.min : 0;
    return { ...f, min, targets, raw, n, bad: !!raw && !(n >= min && n <= f.max),
      skipped: [fits.length - open.length && `${fits.length - open.length} 个已锁定`,
        open.length - targets.length && `${open.length - targets.length} 个已有关键帧或区间值`].filter(Boolean).join("，") };
  });
  const changes = rows.filter(r => r.raw && r.targets.length);
  const patches = new Map<string, Record<string, number>>();
  for (const r of changes) for (const c of r.targets)
    patches.set(c.id, { ...patches.get(c.id), [r.key]: r.n / 100 });
  const removable = batchDelete(t, clips).ops.length;
  return <form className="pad batch" onSubmit={e => {
    e.preventDefault();
    apply([...patches].map(([id, patch]) => ({ op: "update", id, patch })),
      `批量调整 ${patches.size} 个片段 · ${changes.map(r => `${r.label} ${r.n}%`).join("，")}`);
    setValues({});
  }}>
    <h3>已选 {clips.length} 个片段</h3>
    <fieldset disabled={disabled}>
      {rows.map(r => <div key={r.key}>
        <label className="param">
          <span>{r.label}</span>
          <div>
            <input type="number" step="any" min={r.min} max={r.max} placeholder="不变" aria-label={`批量${r.label}`}
              aria-describedby={`batch-${r.key}`} disabled={!r.targets.length} value={r.raw}
              onChange={e => setValues({ ...values, [r.key]: e.target.value })} />
            <small>%</small>
          </div>
        </label>
        <p id={`batch-${r.key}`}>{r.targets.length ? `作用于 ${r.targets.length} 个片段` : "没有可调整的片段"}
          {r.skipped && `，跳过 ${r.skipped}`}</p>
      </div>)}
      <button className="primary" disabled={!patches.size || rows.some(r => r.bad)}>
        应用到 {patches.size} 个片段</button>
      <button type="button" className="tint" data-batch-delete disabled={!removable} onClick={remove}>
        <Trash2 />删除 {removable} 个片段</button>
    </fieldset>
  </form>;
}
