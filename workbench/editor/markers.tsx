import React, { useEffect, useRef, useState } from "react";
import { Bookmark, Trash2 } from "lucide-react";
import { clock, pid } from "./api";

const prefix = `avs:${pid}:marker:`;
type Marker = { frame: number; name: string };

// One key per frame lets separate windows add markers without replacing the list.
function readMarkers(): Marker[] {
  const result: Marker[] = [];
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue;
      const frame = Number(key.slice(prefix.length));
      const name = localStorage.getItem(key)?.trim();
      if (name && Number.isSafeInteger(frame) && frame >= 0 && key === prefix + frame)
        result.push({ frame, name });
    }
  } catch {
    return [];
  }
  return result.sort((a, b) => a.frame - b.frame);
}

export function useMarkers(frame: number, duration: number, fps: number, seek: (n: number) => void) {
  const [items, setItems] = useState(readMarkers);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function sync(e: StorageEvent) {
      if (!e.key || e.key.startsWith(prefix)) setItems(readMarkers());
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  function write(at: number, text?: string) {
    try {
      if (text) localStorage.setItem(prefix + at, text);
      else localStorage.removeItem(prefix + at);
    } catch {
      setError("浏览器无法保存更改，请检查本地存储空间和权限。");
      return;
    }
    setItems(readMarkers());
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
        if (name.trim() && frame < duration) write(frame, name.trim());
      }}>
        <input ref={input} aria-label="标记名称" placeholder="输入标记名称" maxLength={60}
          value={name} onChange={e => setName(e.target.value)} />
        <button className="primary" disabled={!name.trim() || frame >= duration}>{current ? "重命名" : "添加"}</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {items.map(m => <div key={m.frame}>
        <button aria-label={`跳转 ${m.name}`} disabled={m.frame >= duration} onClick={() => {
          dialog.current?.close();
          seek(m.frame);
        }}>{clock(m.frame, fps)} · {m.name}{m.frame >= duration && "（超出片长）"}</button>
        <button aria-label={`删除 ${m.name}`} onClick={() => write(m.frame)}><Trash2 /></button>
      </div>)}
      <footer><small>仅保存在本浏览器，按工程区分</small>
        <button onClick={() => dialog.current?.close()}>关闭</button></footer>
    </dialog>,
    pins: (k: number) => items.filter(m => m.frame < duration).map(m =>
      <button key={m.frame} title={`${clock(m.frame, fps)} ${m.name}`} className="markerPin"
        style={{ left: Math.max(6, k * m.frame) }} onPointerDown={e => e.stopPropagation()}
        onClick={() => seek(m.frame)}><Bookmark /></button>),
  };
}
