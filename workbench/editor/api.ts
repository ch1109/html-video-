import type { Timeline, Clip } from "./composition";
export const pid = new URLSearchParams(location.search).get("project") || "";
export type AiScope = {
  revision: number;
  scope: { start: number; end: number };
};
export type CanvasChange = {
  src: string;
  items: { id: string; name: string; start: number; reason: string;
    status: "ready" | "locked" | "short" | "text" | "missing" }[];
};
export type Marker = { frame: number; name: string };
export type Doc = {
  aiScope: AiScope | null;
  timeline: Timeline;
  title: string;
  sourceChange?: { src: string; version: string; ids: string[] };
  canvas?: string;
  canvases?: Record<string, string>;
  canvasChange?: CanvasChange | null;
  missing: string[];
  markers?: Marker[];
  readonly?: string;
  approved: boolean;
  engine: string;
};
export type Asset = { name: string; src: string; kind: string; group: string;
  assetId?: string; tags?: string[]; thumbnail?: string; seconds?: number; previewError?: string;
  source?: string; purpose?: string; license?: string; sha256?: string; missingFields?: string[];
};
export type Op = {
  op: string;
  newId?: string;
  nextId?: string;
  audioId?: string;
  ids?: string[];
  delta?: number;
  style?: object;
  values?: Record<string, number | null>;
  gain?: number;
  rampFrames?: number;
  id?: string;
  clip?: Partial<Clip>;
  patch?: object;
  start?: number;
  end?: number;
  frame?: number;
  track?: string;
  tracks?: string[];
  index?: number;
};
export async function api(action: string, body: object = {}) {
  const form = body instanceof FormData;
  const r = await fetch(
    `/api/projects/${encodeURIComponent(pid)}/edit/${action}`,
    {
      method: "POST",
      // Let a small edit finish if the tab closes during the request.
      keepalive: action === "apply" && JSON.stringify(body).length < 15000,
      headers: form ? {} : { "Content-Type": "application/json" },
      body: form ? body : JSON.stringify(body),
    },
  );
  const data = await r.json();
  if (!r.ok) throw Object.assign(new Error(data.error), data);
  return data;
}
const mediaCache = new Map<
  string,
  Promise<{
    src: string;
    peaks: number[];
    seconds: number;
    width: number;
    height: number;
    audio: boolean;
  }>
>();
export function media(src: string, mode: string) {
  const k = mode + "|" + src;
  if (!mediaCache.has(k))
    mediaCache.set(
      k,
      api("media", { mode, src }).catch((e) => {
        mediaCache.delete(k);
        throw e;
      }),
    );
  return mediaCache.get(k)!;
}
export function clock(f: number, fps: number) {
  return [Math.floor(f / fps / 60), Math.floor(f / fps) % 60, f % fps]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
}
export function drag(
  move: (e: PointerEvent) => void,
  end: () => void = () => {},
  abort = end,
) {
  function clear() {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", done);
    window.removeEventListener("pointercancel", cancel);
  }
  function done() {
    clear();
    end();
  }
  function cancel() {
    clear();
    abort();
  }
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", done);
  window.addEventListener("pointercancel", cancel);
}
export const uuid = () => crypto.randomUUID().slice(0, 12);

// Workspace preferences stay on this browser and never create project revisions.
export function recall<T>(key: string, fallback: T): T {
  try {
    return (
      JSON.parse(localStorage.getItem(`avs:${pid}:${key}`) || "null") ??
      fallback
    );
  } catch {
    return fallback;
  }
}
export function remember(key: string, data: unknown) {
  try {
    localStorage.setItem(`avs:${pid}:${key}`, JSON.stringify(data));
  } catch {}
}
