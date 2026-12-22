import React, { useEffect, useRef, useState } from "react";
import { Bookmark, Trash2 } from "lucide-react";
import { clock, pid, type Marker } from "./api";

export type MarkerStore = {
  items: Marker[];
  readonly: boolean;
  /** Saves with the project. Rejects when nothing was saved. */
  change: (body: { set?: Marker[]; remove?: number[]; keep?: boolean }) => Promise<void>;
};
const prefix = `avs:${pid}:marker:`;

// Markers used to live only in this browser, one key per frame.
function localMarkers(): Marker[] {
  const result: Marker[] = [];
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue;
      const frame = Number(key.slice(prefix.length));
      const name = localStorage.getItem(key)?.trim().slice(0, 60);
      if (name && Number.isSafeInteger(frame) && frame >= 0 && key === prefix + frame)
        result.push({ frame, name });
    }
  } catch {}
  return result;
}

export function useMarkers(frame: number, duration: number, fps: number, seek: (n: number) => void,
  { items, readonly, change }: MarkerStore) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const old = localMarkers();
    if (!old.length || readonly) return;
    // Names already in the project win. Forget the local copy only once it is saved.
    change({ set: old, keep: true }).then(
      () => old.forEach(m => localStorage.removeItem(prefix + m.frame)), () => {});
  }, []);
  async function write(at: number, text?: string) {
    try {
      await change(text ? { set: [{ frame: at, name: text }] } : { remove: [at] });
    } catch (e: any) {
      setError(`标记没有保存。${e.message || "请稍后重试"}`);
      return;
    }
    setError("");
    if (text) dialog.current?.close();
    else if (at === frame) setName("");
  }
  const current = items.find(m => m.frame === frame);
  return {
    button: <button title="时间线标记" aria-label="时间线标记" onClick={() => {
      seek(frame);
      setName(current?.name || "");
      setError("");
      dialog.current?.showModal();
      input.current?.select();
    }}><Bookmark /></button>,
    panel: <dialog ref={dialog} className="markers" aria-label="时间线标记" onKeyDown={e => e.stopPropagation()}>
      <h3>时间线标记 · {clock(frame, fps)}</h3>
      <form onSubmit={e => {
        e.preventDefault();
        if (name.trim() && frame < duration) void write(frame, name.trim());
      }}>
        <input ref={input} aria-label="标记名称" placeholder="输入标记名称" maxLength={60}
          value={name} onChange={e => setName(e.target.value)} />
        <button className="primary" disabled={readonly || !name.trim() || frame >= duration}>{current ? "重命名" : "添加"}</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {items.map(m => <div key={m.frame}>
        <button aria-label={`跳转 ${m.name}`} disabled={m.frame >= duration} onClick={() => {
          dialog.current?.close();
          seek(m.frame);
        }}>{clock(m.frame, fps)} · {m.name}{m.frame >= duration && "（超出片长）"}</button>
        <button aria-label={`删除 ${m.name}`} disabled={readonly} onClick={() => void write(m.frame)}><Trash2 /></button>
      </div>)}
      <footer><small>随工程保存，不影响成片</small>
        <button onClick={() => dialog.current?.close()}>关闭</button></footer>
    </dialog>,
    pins: (k: number) => items.filter(m => m.frame < duration).map(m =>
      <button key={m.frame} title={`${clock(m.frame, fps)} ${m.name}`} className="markerPin"
        style={{ left: Math.max(6, k * m.frame) }} onPointerDown={e => e.stopPropagation()}
        onClick={() => seek(m.frame)}><Bookmark /></button>),
  };
}
