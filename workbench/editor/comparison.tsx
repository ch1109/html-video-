import { useState } from "react";
import { api, type Doc } from "./api";
import { page } from "./composition";

export type Side = "before" | "after";
export type Pair = Record<Side, Doc> & { picture: Side; audio: Side };

// Only the player receives this mix. Keep the real timeline for the inspector and tracks.
export function mix(pair: Pair) {
  const visual = pair[pair.picture], sound = pair[pair.audio];
  if (visual === sound) return visual;
  const t = visual.timeline, audio = sound.timeline;
  const audible = new Set(audio.tracks.filter(tr => !tr.hidden && !tr.muted).map(tr => tr.id));
  const layers = audio.clips.filter(c => audible.has(c.track) && !c.muted &&
    (c.kind === "audio" || c.kind === "video" || (c.kind === "canvas" && !page(sound, c) && c.src)));
  return {
    ...visual,
    missing: [...new Set([...visual.missing, ...sound.missing])],
    timeline: {
      ...t,
      tracks: [...t.tracks.map(tr => ({ ...tr, muted: true })), { id: ":sound", name: "试听" }],
      clips: [...t.clips.filter(c => c.kind !== "audio"),
        ...layers.map(c => ({ ...c, id: ":" + c.id, track: ":sound", kind: "audio", transition: undefined }))],
    },
  };
}

const labels: Record<string, string> = {
  visualRanges: "区间画面", fieldLocks: "属性锁", x: "横向位置", y: "纵向位置", text: "文字", volume: "音量", duration: "时长（帧）",
  start: "开始帧", offset: "素材入点", gainRanges: "区间音量（局部帧）", muted: "静音",
  track: "轨道", order: "轨道顺序", name: "名称", kind: "类型", src: "来源", params: "动画文字", canvasSrc: "画面版本", cue: "镜头序号",
  locked: "锁定", hidden: "隐藏", fadeIn: "淡入帧数", fadeOut: "淡出帧数",
};
type Row = {group: string; id: string; field: string; before: unknown; after: unknown};
function format(v: unknown) {
  if (v == null) return "—";
  if (typeof v === "boolean") return v ? "开" : "关";
  if (typeof v === "string") return v || "（空）";
  return JSON.stringify(v);
}
export function FieldDiff({target}: {target: number}) {
  const [rows, setRows] = useState<Row[]>();
  const [error, setError] = useState("");
  return <details onToggle={e => {
    if (!e.currentTarget.open || rows) return;
    setError("");
    api("diff", { target }).then(d => setRows(d.changes)).catch(e => setError(e.message));
  }}>
    <summary>查看修改明细</summary>
    {!rows ? error || "正在读取…" : !rows.length ? "没有字段变化" : rows.map(row => {
      const key = row.field.replace(/^keyframes\./, "");
      return <div className="fieldDiff" key={`${row.group}:${row.id}:${row.field}`}>
        <small>{row.group === "tracks" ? "轨道" : "片段"} {row.id} · {labels[key] || key}{row.field !== key && "关键帧"}</small>
        <div><del>{format(row.before)}</del> → <ins>{format(row.after)}</ins></div>
      </div>;
    })}
  </details>;
}
