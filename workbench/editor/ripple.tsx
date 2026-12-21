import React, { useMemo, useRef, useState } from "react";
import type { Clip, Timeline } from "./composition";
import type { Op } from "./api";

type Props = {
  t: Timeline;
  clip: Clip;
  disabled: boolean;
  apply: (ops: Op[], note: string) => void;
};

export function Ripple({ t, clip, disabled, apply }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [tracks, setTracks] = useState([clip.track]);
  const end = clip.start + clip.duration;
  const rows = useMemo(() => t.tracks.map(tr => {
    const affected = t.clips.filter(x => x.track === tr.id && x !== clip &&
      x.start + x.duration > clip.start);
    const blocked = tr.locked ? "轨道已锁定"
      : affected.some(x => x.locked) ? "有锁定片段"
      : affected.some(x => x.start < end) ? "与删除区间重叠" : "";
    return { ...tr, blocked, count: affected.length };
  }), [t, clip, end]);
  const selected = rows.filter(row => tracks.includes(row.id));
  const count = selected.reduce((sum, row) => sum + row.count, 0);
  const blocked = selected.some(row => row.blocked);
  return <>
    <button title="波纹删除" disabled={disabled || clip.locked}
      onClick={() => {
        setTracks([clip.track]);
        dialog.current?.showModal();
      }}>波纹删除</button>
    <dialog className="ripple" ref={dialog} aria-label="波纹删除"
      onKeyDown={e => e.stopPropagation()}>
      <h3>波纹删除 · {clip.duration} 帧</h3>
      <p>删除「{clip.name || clip.text || clip.id}」（第 {clip.start} 至 {end - 1} 帧）。
        勾选要同步前移的轨道，未勾选的轨道保持原位。</p>
      {rows.map(row => <label key={row.id}>
        <input type="checkbox" value={row.id} checked={tracks.includes(row.id)}
          disabled={row.id === clip.track || !!row.blocked || !row.count}
          onChange={e => setTracks(e.target.checked ? [...tracks, row.id]
            : tracks.filter(id => id !== row.id))} />
        {row.name}{row.id === clip.track && "（当前）"}
        <small>{row.blocked || (row.count ? `${row.count} 个后续片段` : "无后续片段")}</small>
      </label>)}
      <p>{blocked ? "当前轨道无法同步前移，请先处理冲突。"
        : `删除 1 个片段，前移 ${count} 个片段。可一次撤销。`}</p>
      <footer>
        <button onClick={() => dialog.current?.close()}>取消</button>
        <button className="primary" disabled={disabled || blocked || clip.locked}
          onClick={() => {
            dialog.current?.close();
            apply([{ op: "rippleDelete", id: clip.id, tracks }],
              `波纹删除 ${clip.duration} 帧 · 前移 ${count} 个片段`);
          }}>确认删除</button>
      </footer>
    </dialog>
  </>;
}
