import { mix, type Pair, type Side } from "./comparison";
import { editorShortcut, ShortcutHelp } from "./shortcuts";
import { useDrafts, Recovery } from "./drafts";
import React, { useState, useRef, useEffect, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { Player, type PlayerRef } from "@remotion/player";
import {
  ArrowLeft,
  CheckCheck,
  Clock3,
  Minimize2,
  Maximize2,
  Undo2,
  Redo2,
  ArrowUpFromLine,
  PanelLeft,
  PanelRight,
  Frame,
  Cpu,
  SkipBack,
  SkipForward,
  Play,
  Pause,
  Repeat,
  Film as FilmIcon,
  X,
  Clapperboard,
  ChevronRight,
  Expand,
} from "lucide-react";
import { Film, clamp, value, type Clip, type Change } from "./composition";
import {
  api,
  recall,
  remember,
  pid,
  uuid,
  media,
  clock,
  drag,
  type Doc,
  type Op,
  type Asset,
} from "./api";
import { Tracks } from "./timeline";
import { batchDelete, BatchInspector } from "./batch";
import { LookButton } from "./looks";
import { Issues, type Issue } from "./issues";
import { CanvasUpdate } from "./canvasUpdate";
import { animated, Inspector, Library, Records } from "./panels";
/** 左侧紧凑垂直工具轨宽度（展开抽屉前将最大水平空间归还检视器） */
const RAIL_W = 56;
/** 根据视口尺寸与活跃轨道数量计算安全布局边界，保证 1440px 检视器 >= 45%、1024px >= 32%，同时多轨工程无需上下滚动遮挡 */
function layoutBounds(w: number, h: number, activeTracks = 2) {
  const narrow = w <= 1180;
  const compact = w <= 1080;
  const maxL = w < 900 ? RAIL_W : compact ? 248 : narrow ? 260 : Math.floor(w * 0.36);
  const defaultDrawerW = compact ? 248 : narrow ? 256 : 296;
  const maxR = w < 730 ? 0 : compact ? 232 : narrow ? 244 : Math.floor(w * 0.34);
  const defaultR = w < 730 ? 0 : compact ? 228 : narrow ? 240 : 272;
  const maxB = narrow
    ? Math.max(145, Math.min(256, Math.round(h * 0.34), h - 320))
    : Math.max(145, Math.min(Math.round(h * 0.42), h - 340));
  // 2–3 条活跃轨保持 202–224px 紧凑黄金比例；5+ 条密集多轨按实需高度自动延展，避免顶轨滚入吸顶标尺下方
  const neededB =
    activeTracks >= 5
      ? 68 + activeTracks * 36 + 10
      : h <= 780
        ? 202
        : h <= 920
          ? 224
          : 248;
  const defaultB = clamp(Math.round(neededB), 145, maxB);
  return { narrow, compact, maxL, defaultDrawerW, maxR, defaultR, maxB, defaultB };
}

function App({ initial }: { initial: Doc }) {
  const [workspace] = useState(() =>
    recall<
      Partial<{
        v: number;
        frame: number;
        selected: string;
        L: number;
        drawer: boolean;
        drawerW: number;
        R: number;
        B: number;
        fold: boolean;
        loop: [number, number];
      }>
    >("workspace", {}),
  );
  const [replaceId, replacing] = useState("");
  const [doc, setDoc] = useState(initial),
    [pair, setPair] = useState<Pair>(),
    [selected, select] = useState(
      initial.timeline.clips.find((x) => x.id === workspace.selected)?.id || "",
    ),
    [frame, setFrame] = useState(
      clamp(workspace.frame ?? 0, 0, initial.timeline.duration - 1),
    ),
    [playing, play] = useState(false),
    [safe, setSafe] = useState(false),
    [loop, setLoop] = useState<[number, number] | undefined>(workspace.loop),
    [files, setFiles] = useState<Record<string, string>>({}),
    [tab, setTab] = useState("属性"),
    [assets, setAssets] = useState<Asset[]>([]),
    [busy, save] = useState(false),
    [toast, tell] = useState(""),
    [job, setJob] = useState(""),
    [cancelId, setCancelId] = useState(""),
    [output, setOutput] = useState(""),
    [issues, setIssues] = useState<Issue[]>([]),
    [group, setGroup] = useState<string[]>([]),
    [preview, setPreview] = useState<Clip>(),
    [proxy, setProxy] = useState(true);
  const initialActiveTracks = useMemo(() => {
    const used = new Set(initial.timeline.clips.map((x) => x.track));
    return Math.max(2, used.size);
  }, [initial.timeline.clips]);
  const initialBounds = layoutBounds(innerWidth, innerHeight, initialActiveTracks);
  const isV2Workspace = workspace.v === 2;
  // 默认收起左侧素材抽屉、仅保留 56px 垂直工具轨，最大化检视器面积
  const [drawerOpen, setDrawerOpen] = useState(
      isV2Workspace && !initialBounds.compact ? !!workspace.drawer : false,
    ),
    [drawerW, setDrawerW] = useState(
      clamp(
        isV2Workspace && workspace.drawerW
          ? workspace.drawerW
          : initialBounds.defaultDrawerW,
        220,
        Math.max(220, initialBounds.maxL),
      ),
    ),
    [R, right] = useState(
      innerWidth < 730
        ? 0
        : Math.min(
            isV2Workspace && workspace.R !== undefined
              ? workspace.R
              : initialBounds.defaultR,
            initialBounds.maxR,
          ),
    ),
    [B, bottom] = useState(
      clamp(
        isV2Workspace && workspace.B !== undefined
          ? workspace.B
          : initialBounds.defaultB,
        145,
        initialBounds.maxB,
      ),
    ),
    [fold, foldBottom] = useState(workspace.fold ?? false);
  const L = drawerOpen ? Math.min(drawerW, Math.max(220, initialBounds.maxL)) : RAIL_W;
  const openDrawer = () => {
    if (innerWidth <= 1080) right(0);
    setDrawerOpen(true);
  };
  const toggleDrawer = () => {
    if (!drawerOpen && innerWidth <= 1080) right(0);
    setDrawerOpen((v) => !v);
  };
  const player = useRef<PlayerRef>(null),
    viewer = useRef<HTMLDivElement>(null),
    timer = useRef(0),
    startingJob = useRef(false),
    pending = useRef(false),
    dragging = useRef(false);
  const old = pair?.[pair.picture];
  const playback = useMemo(() => pair ? mix(pair) : doc, [pair, doc]);
  const shown = old || doc,
    t = shown.timeline,
    live = doc.timeline,
    rev = live.revision,
    disabled = !!(doc.approved || doc.readonly || old || busy),
    c = t.clips.find((x) => x.id === selected),
    fps = t.fps;
  // Any single selection replaces the group. Deleted clips drop out of it.
  const chosen = group.length > 1 && group[0] === selected
    ? t.clips.filter((x) => group.includes(x.id)) : c ? [c] : [];
  const picked = new Set(chosen.map((x) => x.id));
  const drafts = useDrafts(doc, update);
  const firstFrame = useRef(frame);
  useEffect(() => {
    if (old) return;
    const persist = () =>
      remember("workspace", {
        v: 2,
        frame,
        selected,
        L,
        drawer: drawerOpen,
        drawerW,
        R,
        B,
        fold,
        loop,
      });
    if (!playing || frame % fps === 0) persist();
    window.addEventListener("pagehide", persist);
    return () => window.removeEventListener("pagehide", persist);
  }, [frame, selected, L, drawerOpen, drawerW, R, B, fold, loop, old, playing, fps]);
  useEffect(() => {
    const resize = () => {
      const bounds = layoutBounds(innerWidth, innerHeight);
      bottom((n) => clamp(n, 145, bounds.maxB));
      if (bounds.compact) {
        setDrawerOpen(false);
        right((n) => (n ? Math.min(n, bounds.maxR) : 0));
      } else if (bounds.narrow) {
        setDrawerW((n) => Math.min(n, bounds.maxL));
        right((n) => (n ? Math.min(n, bounds.maxR) : 0));
      }
      if (innerWidth < 900) setDrawerOpen(false);
      if (innerWidth < 730) right(0);
    };
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  function notify(msg: string) {
    tell(msg);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => tell(""), 4800);
  }
  function error(err: any) {
    notify(
      [err.message, err.details?.ids?.join("、")].filter(Boolean).join(" · "),
    );
  }
  function refresh() {
    api("assets")
      .then((x) => setAssets(x.assets))
      .catch(error);
  }
  // Where the playhead is going, which can be ahead of the last render.
  const playhead = useRef(frame);
  const stepping = useRef(0);
  function seek(n: number) {
    clearTimeout(stepping.current);
    stepping.current = 0;
    const f = clamp(n, 0, t.duration - 1);
    playhead.current = f;
    player.current?.pause();
    player.current?.seekTo(f);
    setFrame(f);
  }
  // Key repeat can outrun rendering. One seek per key would nest over 50 updates,
  // so React throws #185 and that step is lost. Seek on the first key, then count
  // the keys that arrive before the browser is free and seek once for all of them.
  function step(delta: number) {
    const next = clamp(playhead.current + delta, 0, t.duration - 1);
    if (stepping.current) {
      playhead.current = next;
      return;
    }
    seek(next);
    stepping.current = window.setTimeout(() => {
      stepping.current = 0;
      if (playhead.current !== next) seek(playhead.current);
    });
  }
  function reveal(id: string, at: number) {
    foldBottom(false);
    choose(id);
    seek(at);
  }
  // Opened from a finding on the review page. Drop the parameters so a reload keeps the user's place.
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const [version, at, kind] = ["version", "frame", "kind"].map(k => q.get(k));
    if (!version || !at) return;
    // Keep the version so the way back opens the same cut.
    history.replaceState(null, "", "?" + new URLSearchParams({ project: pid, version }));
    api("locate", { version, frame: Number(at), ...(kind ? { kind } : {}) }).then(d => {
      if (d.clipId && kind) reveal(d.clipId, d.frame);
      else {
        select("");
        seek(d.frame);
      }
      if (d.note) notify(d.note);
    }).catch(error);
  }, []);
  function show(s: string) {
    setTab(s);
    if (innerWidth <= 1080) setDrawerOpen(false);
    if (!R) right(layoutBounds(innerWidth, innerHeight).defaultR || 232);
  }
  function choose(id: string) {
    replacing("");
    select(id);
    if (tab !== "AI 编辑" && !old) setTab("属性");
  }
  function update(d: Doc) {
    setDoc(d);
    if (!old) {
      if (selected && !d.timeline.clips.some((x) => x.id === selected))
        select("");
      if ((player.current?.getCurrentFrame() ?? 0) >= d.timeline.duration)
        seek(d.timeline.duration - 1);
    }
  }
  useEffect(() => {
    refresh();
    document.title = doc.title + " · 剪辑台";
    const pl = player.current!;
    pl.addEventListener("frameupdate", (e) => {
      if (!stepping.current) playhead.current = e.detail.frame;
      setFrame(e.detail.frame);
    });
    pl.addEventListener("pause", () => play(false));
    pl.addEventListener("play", () => play(true));
    pl.addEventListener("ended", () => play(false));
  }, []);
  useEffect(() => {
    let active = true;
    const id = setInterval(async () => {
      if (
        doc.approved ||
        pending.current ||
        !drafts.canRefresh() ||
        dragging.current ||
        document.hidden ||
        document.activeElement?.matches(
          ".inspector fieldset input,.inspector fieldset textarea,.inspector fieldset select",
        )
      )
        return;
      try {
        const d = await api("get", { since: rev });
        if (
          !active ||
          pending.current ||
          !drafts.canRefresh() ||
          dragging.current ||
          document.activeElement?.matches(
            ".inspector fieldset input,.inspector fieldset textarea,.inspector fieldset select",
          )
        )
          return;
        if (!d.unchanged) {
          update(d);
          refresh();
          const last = d.timeline.history.at(-1);
          notify(
            (last?.source === "ai" ? "AI 已更新 · " : "工程已更新 · ") +
              (last?.note || ""),
          );
        } else if (
          String(d.missing) !== String(doc.missing) ||
          d.sourceChange?.src !== doc.sourceChange?.src ||
          JSON.stringify(d.canvasChange) !== JSON.stringify(doc.canvasChange ?? null) ||
          JSON.stringify(d.aiScope) !== JSON.stringify(doc.aiScope) ||
          JSON.stringify(d.markers) !== JSON.stringify(doc.markers)
        )
          setDoc((x) => ({
            ...x,
            missing: d.missing,
            aiScope: d.aiScope,
            sourceChange: d.sourceChange,
            canvasChange: d.canvasChange,
            markers: d.markers,
          }));
      } catch (e) {
        error(e);
      }
    }, 1350);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [
    rev,
    doc.missing,
    old,
    selected,
    doc.approved,
    doc.sourceChange?.src,
    doc.canvasChange,
    doc.aiScope,
    doc.markers,
  ]);
  useEffect(() => {
    let active = true;
    if (!proxy) setFiles({});
    if (proxy)
      for (const src of new Set(
        t.clips
          .filter(
            (x) =>
              x.kind === "video" &&
              x.src?.endsWith(".mp4") &&
              !shown.missing.includes(x.src),
          )
          .map((x) => x.src!),
      )) {
        media(src, "info")
          .then(async (m) => {
            if (Math.max(m.width, m.height) < 1600) return;
            const data = await media(src, "proxy");
            if (active)
              setFiles((x) =>
                x[src] === data.src ? x : { ...x, [src]: data.src },
              );
          })
          .catch(() => notify("代理生成失败，继续使用原片"));
      }
    return () => {
      active = false;
    };
  }, [t, proxy, shown.missing]);
  async function change(action: string, body: object = {}, next?: string) {
    if (disabled || pending.current) {
      notify(old ? "请先返回当前版本" : "当前暂不可编辑");
      return;
    }
    const saved = await drafts.flush();
    if (!saved || pending.current) return;
    pending.current = true;
    save(true);
    try {
      const d = await api(action, {
        revision: saved.timeline.revision,
        ...body,
      });
      update(d);
      if (next) choose(next);
    } catch (e: any) {
      error(e);
      if (e.code === "EDIT_CONFLICT") update(await api("get"));
    } finally {
      save(false);
      pending.current = false;
    }
  }
  function apply(operations: Op[], note: string, next?: string) {
    return change("apply", { operations, note }, next);
  }
  function patch(x: Partial<Clip>, target = c) {
    if (target)
      apply(
        [{ op: "update", id: target.id, patch: x }],
        "调整 · " + (target.name || target.text || "片段"),
      );
  }
  function add(x: Partial<Clip>) {
    if (disabled) return;
    const id = uuid();
    const clip = {
      start: frame,
      duration: fps * 3,
      offset: 0,
      ...(x.track === "caption" ? { y: Math.round(t.height * 0.33) } : {}),
      ...x,
      id,
    };
    apply([{ op: "add", clip }], "添加 · " + (x.name || "片段"), id);
  }
  async function insert(
    a: Asset,
    replace = false,
    start = frame,
    track?: string,
  ) {
    try {
      if (a.kind === "font") {
        if (c?.kind !== "text") return notify("请先选中文字");
        return patch({ fontSrc: a.src, font: a.name });
      }
      const m = ["video", "audio"].includes(a.kind)
        ? await media(a.src, "info")
        : null;
      const duration = m ? Math.max(1, Math.round(m.seconds * fps)) : fps * 3;
      const x = { kind: a.kind, name: a.name, src: a.src, duration, offset: 0 };
      const pending = t.clips.find(
        (x) =>
          x.kind === "pending" &&
          x.track === (track || "video") &&
          start >= x.start &&
          start < x.start + x.duration,
      );
      if (!replace && pending && a.kind !== "audio") {
        patch(
          {
            ...x,
            duration: m
              ? Math.min(pending.duration, duration)
              : pending.duration,
          },
          pending,
        );
        return;
      }
      if (replace && c) {
        if (c.kind === "audio") {
          if (a.kind !== "audio" && !m?.audio)
            return notify("该素材没有音轨，请选择带声音的素材");
          x.kind = "audio";
        } else if (!["video", "image"].includes(a.kind))
          return notify("请选择视频或图片替换画面");
        replacing("");
        patch({
          ...x,
          duration: m ? Math.min(c.duration, duration) : c.duration,
        });
        return;
      }
      add({
        ...x,
        start,
        track:
          track ||
          (a.kind === "audio"
            ? "music"
            : a.kind === "video" && !t.clips.some((x) => x.track === "video")
              ? "video"
              : "overlay"),
      });
    } catch (e) {
      error(e);
    }
  }
  function cmd(action: string) {
    if (!c || disabled) return;
    if (action === "delete" && chosen.length > 1) {
      const { ops, note } = batchDelete(t, chosen);
      if (!ops.length) return notify("所选片段都已锁定，未删除");
      return void apply(ops, note);
    }
    const id = c.id;
    if (action === "lock") patch({ locked: !c.locked });
    if (action === "delete") apply([{ op: "delete", id }], "删除 · " + c.name);
    if (action === "split")
      apply([{ op: "split", id, frame: playhead.current }], "分割 · " + c.name);
  }
  function onDrag(e: React.PointerEvent, x: Clip, mode: string) {
    e.preventDefault();
    choose(x.id);
    player.current?.pause();
    if (
      x.locked ||
      (mode === "move" && x.fieldLocks?.includes("position")) ||
      disabled ||
      t.tracks.find((tr) => tr.id === x.track)?.locked
    )
      return;
    const f = (player.current?.getCurrentFrame() ?? frame) - x.start;
    const keys = mode === "move" ? ["x", "y"] : [mode];
    if (keys.some(k => x.visualRanges?.[k]?.some(r => r.start <= f && f < r.end))) {
      notify("该帧有区间覆盖，请在「区间画面」中修改或恢复");
      return;
    }
    dragging.current = true;
    const box = e.currentTarget
      .closest<HTMLElement>("[data-layer]")!
      .getBoundingClientRect();
    const u = viewer.current!.getBoundingClientRect();
    const ratio = Math.min(u.width / t.width, u.height / t.height);
    const sx = e.clientX,
      sy = e.clientY,
      cx = box.x + box.width / 2,
      cy = box.y + box.height / 2;
    let part: Partial<Clip> | undefined;
    drag(
      (ev) => {
        const dx = ev.clientX - sx,
          dy = ev.clientY - sy;
        if (Math.hypot(dx, dy) < 2) return;
        const diff =
          mode === "scale"
            ? {
                scale: clamp(
                  (value(x, "scale", f, 1) *
                    Math.hypot(ev.clientX - cx, ev.clientY - cy)) /
                    Math.max(1, Math.hypot(sx - cx, sy - cy)),
                  0.01,
                  20,
                ),
              }
            : mode === "rotation"
              ? {
                  rotation: Math.round(
                    value(x, "rotation", f) +
                      ((Math.atan2(ev.clientY - cy, ev.clientX - cx) -
                        Math.atan2(sy - cy, sx - cx)) *
                        180) /
                        Math.PI,
                  ),
                }
              : {
                  x: Math.round(value(x, "x", f) + dx / ratio),
                  y: Math.round(value(x, "y", f) + dy / ratio),
                };
        part = animated(x, f, diff);
        setPreview({ ...x, ...part });
      },
      () => {
        dragging.current = false;
        setPreview(undefined);
        if (part) patch(part, x);
      },
      () => {
        dragging.current = false;
        setPreview(undefined);
      },
    );
  }
  function editText(x: Clip) {
    if (disabled || x.kind !== "text" || x.locked || x.fieldLocks?.includes("text")) return;
    const text = prompt("编辑文字", x.text);
    if (text !== null && text !== x.text) {
      drafts.edit(x, { key: "text", label: "文字内容", raw: text });
      void drafts.flush();
    }
  }
  const readOnly = !!(doc.approved || doc.readonly || old);
  const props = useMemo(
    () => ({
      timeline: preview && !old
        ? {
            ...t,
            clips: t.clips.map((x) => (x.id === preview.id ? preview : x)),
          }
        : playback.timeline,
      canvas: shown.canvas,
      canvases: shown.canvases,
      missing: playback.missing,
      selected: playing || readOnly ? "" : selected,
      readOnly,
      safe,
      onDrag,
      onText: editText,
      files,
    }),
    [
      shown,
      playback,
      selected,
      readOnly,
      safe,
      preview,
      files,
      playing,
      playing ? 0 : frame,
      disabled,
    ],
  );
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (drafts.issue || output) return;
      const action = editorShortcut(e);
      if (!action || action === "copy" || action === "paste") return;
      if (action === "clear" && document.fullscreenElement) return;
      e.preventDefault();
      if (action === "back" || action === "forward") return step(action === "back" ? -1 : 1);
      if (stepping.current) seek(playhead.current);
      const frame = playhead.current;
      switch (action) {
        case "clear":
          select("");
          if (pair) switchPair();
          else { compareRequest.current++; setLoop(undefined); }
          break;
        case "in":
          setLoop([frame, loop && loop[1] > frame ? loop[1] : t.duration]);
          break;
        case "out":
          setLoop([loop && loop[0] <= frame ? loop[0] : 0, frame + 1]);
          break;
        case "play": player.current?.toggle(); break;
        case "delete":
        case "split": cmd(action); break;
        case "undo":
        case "redo":
          if (!disabled && live[action].length) void change(action);
          break;
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  const outputCloseRef = useRef<HTMLButtonElement>(null);
  /** 导出/预览弹层开启时监听 Escape 关闭并妥善管理焦点 */
  useEffect(() => {
    if (!output) return;
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    outputCloseRef.current?.focus();
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      setOutput("");
    };
    window.addEventListener("keydown", onEsc, true);
    return () => {
      window.removeEventListener("keydown", onEsc, true);
      prev?.focus?.();
    };
  }, [output]);
  const compareRequest = useRef(0);
  const savedLoop = useRef<[number, number] | undefined>(undefined);
  function switchPair(next?: Pair) {
    compareRequest.current++;
    const duration = next ? next[next.picture].timeline.duration : live.duration;
    const at = player.current?.getCurrentFrame() ?? frame;
    if (at >= duration) {
      seek(duration - 1);
      notify("该版本较短，已停在最后一帧");
    }
    if (!pair && next) {
      savedLoop.current = loop;
      setLoop(undefined);
    } else if (!next) {
      player.current?.pause();
      setLoop(savedLoop.current);
    }
    setPair(next);
  }
  async function compare(n: number, event: Change, replay = false) {
    const ticket = ++compareRequest.current;
    player.current?.pause();
    try {
      const [before, after] = await Promise.all([event.revision - 1, event.revision].map(target => api("get", {target})));
      if (ticket !== compareRequest.current) return;
      const side = n === event.revision ? "after" : "before";
      switchPair({before, after, picture: side, audio: side});
      if (replay) {
        const lo = Math.min(event.start, after.timeline.duration - 1);
        setLoop([lo, Math.min(event.end, after.timeline.duration)]);
        const current = compareRequest.current;
        requestAnimationFrame(() => {
          if (compareRequest.current !== current) return;
          player.current?.seekTo(lo);
          player.current?.play();
        });
      }
    } catch (e) {
      if (ticket === compareRequest.current) error(e);
    }
  }
  async function clone() {
    try {
      const d = await api("clone", {
        newProjectId: "EDIT-" + uuid(),
        title: doc.title + "（剪辑副本）",
      });
      location.search = "?project=" + d.projectId;
    } catch (e) {
      error(e);
    }
  }
  async function exportJob(action: string) {
    if (startingJob.current) return;
    startingJob.current = true;
    setIssues([]);
    try {
      const saved = await drafts.flush();
      if (!saved) return;
      const incomplete = saved.timeline.clips.find(
        (x) =>
          x.kind === "pending" &&
          (action === "render" ||
            (action === "preview" &&
              (!range ||
                (x.start < range[1] && x.start + x.duration > range[0])))),
      );
      const missing =
        action !== "separate" &&
        saved.timeline.clips.find(
          (x) =>
            (action !== "preview" ||
              !range ||
              (x.start < range[1] && x.start + x.duration > range[0])) &&
            ((x.src && saved.missing.includes(x.src)) ||
              (x.fontSrc && saved.missing.includes(x.fontSrc))),
        );
      if (missing) {
        show("属性");
        select(missing.id);
        seek(missing.start);
        foldBottom(false);
        return notify(
          `「${missing.name || "片段"}」缺少素材，请恢复原文件或选择「替换素材」`,
        );
      }
      if (incomplete) {
        show("属性");
        select(incomplete.id);
        seek(incomplete.start);
        foldBottom(false);
        return notify(
          `「${incomplete.name || "镜头"}」还缺画面，点击右侧「替换素材」补齐后再试`,
        );
      }

      setJob("准备中…");
      const j = await api(action, {
        revision: saved.timeline.revision,
        ...(action === "preview" && range
          ? { start: range[0], end: range[1] }
          : {}),
      });
      if (action === "render") setCancelId(j.id);
      for (;;) {
        await new Promise((r) => setTimeout(r, 850));
        const { job: x } = await (await fetch("/api/jobs/" + j.id)).json();
        const count = [...x.logs.matchAll(/Rendered (\d+)\/(\d+)/g)].at(-1);
        setJob(
          count
            ? `合成 ${Math.round((100 * +count[1]) / +count[2])}%`
            : "生成中…",
        );
        if (x.status === "running") continue;
        if (x.status === "cancelled") { notify("已取消导出"); return; }
        if (!x.status.startsWith("done")) {
          const found = action === "render" ? (await api("issues")).issues : [];
          if (found.length) {
            setIssues(found);
            return;
          }
          throw Error(
            "未完成 · " +
              x.logs
                .trim()
                .split("\n")
                .at(-1)
                ?.replace(/^[\w.]+(?:Error|Exception):\s*/, ""),
          );
        }
        refresh();
        if (action === "separate") {
          update(await api("get"));
          notify("镜头与字幕已分离");
        } else {
          setOutput(x.artifactUrl);
          if (x.metrics?.cacheHit) notify("已复用相同区间的预览");
        }
        break;
      }
    } catch (e) {
      error(e);
    } finally {
      setCancelId("");
      startingJob.current = false;
      setJob("");
    }
  }
  const range =
    loop && loop[0] < t.duration && loop[1] <= t.duration ? loop : undefined;
  const back = `/#watch/${encodeURIComponent(pid)}`;
  // 回看片时带上版本和时间。时间线改动过就由后端换算，换算不了也照样能回去。
  async function goBack(e: { preventDefault(): void; metaKey: boolean; ctrlKey: boolean }, latest = false) {
    if (e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    const version = latest ? null : new URLSearchParams(location.search).get("version");
    let to = back;
    try {
      const d = await api("locate", { ...(version ? { version } : {}), frame: playhead.current, back: true });
      to += "?" + new URLSearchParams({ v: d.version, t: ((d.frame + 0.25) / fps).toFixed(4), ...(d.note ? { note: d.note } : {}) });
    } catch {
      if (version) to += "?" + new URLSearchParams({ v: version });
    }
    location.href = to;
  }
  return (
    <>
      <main
        inert={!!drafts.issue}
        style={{
          gridTemplateRows: `48px minmax(0,1fr) 3px ${fold ? 38 : B}px`,
        }}
      >
        <header>
          <a href={back} onClick={goBack} title="回看片">
            <ArrowLeft />
            <span>回看片</span>
          </a>
          <span className="brand">
            <Clapperboard />
          </span>
          <h2>{doc.title}</h2>
          {doc.sourceChange && !doc.approved && (
            <button
              disabled={disabled || !!drafts.batch}
              onClick={async () => {
                const change = doc.sourceChange!;
                const replace = confirm(
                  `来源已有新版本，更新 ${change.ids.length} 个片段？取消后可选择保留旧来源。`,
                );
                if (!replace && !confirm("继续使用旧来源并关闭本次提醒？"))
                  return;
                try {
                  update(
                    await api("source", {
                      revision: rev,
                      src: change.src,
                      keep: !replace,
                    }),
                  );
                } catch (e) {
                  error(e);
                }
              }}
            >
              来源有新版
            </button>
          )}
          {doc.canvasChange && !doc.approved && !doc.readonly && (
            <CanvasUpdate
              change={doc.canvasChange}
              disabled={disabled || !!drafts.batch}
              locate={(id, frame) => {
                select(id);
                seek(frame);
              }}
              apply={apply}
            />
          )}
          <small role="status" className={"saveChip tnum " + (drafts.batch ? "unsaved" : "")}>
            {drafts.batch || busy ? <Clock3 /> : <CheckCheck />}
            {drafts.issue
              ? "待处理"
              : busy || drafts.saving
                ? "保存中"
                : drafts.batch
                  ? "待保存"
                  : doc.approved
                    ? "已验收"
                    : doc.readonly
                      ? "只读"
                      : "已自动保存"}{" "}
            · R{rev}
          </small>
          <i />
          <button
            title="撤销"
            disabled={disabled || !live.undo.length}
            onClick={() => change("undo")}
          >
            <Undo2 />
          </button>
          <button
            title="重做"
            disabled={disabled || !live.redo.length}
            onClick={() => change("redo")}
          >
            <Redo2 />
          </button>
          <span className="spacer" />
          <LookButton
            project={pid}
            label={range ? "循环区间" : c ? "选中的片段" : "整部作品"}
            span={range ? [range[0] / fps, range[1] / fps] : c ? [c.start / fps, (c.start + c.duration) / fps] : [0, t.duration / fps]}
            onOpen={() => player.current?.pause()}
            onApplied={(payload) => {
              const scope = range ? "循环区间" : c ? "选中的片段" : "整部作品";
              notify(payload.label ? `已记录风格「${payload.label}」到${scope}（待重新渲染/交回 AI 应用）` : `已保存风格选择到${scope}`);
            }}
          />
          <ShortcutHelp />
          {cancelId && <button onClick={async () => {
            setCancelId("");
            try {
              const response = await fetch(`/api/jobs/${cancelId}/cancel`, {method:"POST"});
              if (!response.ok) throw Error((await response.json()).error || "取消失败");
              notify("已请求取消，正在等待导出结束");
            } catch (e:any) { error(e); }
          }}>取消导出</button>}
          {doc.approved ? (
            <button className="primary" onClick={clone}>
              复制后编辑
            </button>
          ) : (
            <button
              className="primary"
              disabled={disabled || !!job}
              onClick={() => exportJob("render")}
            >
              <ArrowUpFromLine />
              {job || "导出"}
            </button>
          )}
        </header>
        <div
          className="top"
          style={{
            gridTemplateColumns: `${L}px ${drawerOpen ? 3 : 0}px minmax(0,1fr) ${R ? 3 : 0}px ${R}px`,
          }}
        >
          <Library
            open={drawerOpen}
            onOpen={openDrawer}
            onToggle={toggleDrawer}
            replacing={!!c && c.id === replaceId}
            cancel={() => replacing("")}
            assets={assets}
            t={t}
            frame={frame}
            effect={(target, props, label, f) => {
              if (disabled) return notify("当前不可编辑");
              seek(f);
              show("属性");
              void apply(
                [{ op: "update", id: target.id, patch: props }],
                label,
                target.id,
              );
            }}
            selected={c}
            add={add}
            insert={insert}
            patch={patch}
            refresh={refresh}
            notify={notify}
          />
          <div
            className="resize"
            onPointerDown={() =>
              drag((e) => {
                if (e.clientX < 150) {
                  setDrawerOpen(false);
                  return;
                }
                const bounds = layoutBounds(innerWidth, innerHeight);
                setDrawerOpen(true);
                setDrawerW(clamp(e.clientX, 220, Math.max(220, bounds.maxL)));
              })
            }
          />
          <section className="stage">
            <div className="line">
              <button
                className={drawerOpen ? "active" : ""}
                title={drawerOpen ? "收起素材抽屉" : "展开素材抽屉"}
                aria-label={drawerOpen ? "收起素材抽屉" : "展开素材抽屉"}
                onClick={toggleDrawer}
              >
                <PanelLeft />
              </button>
              <small className="viewerMeta tnum">
                {t.width} × {t.height} · {fps} fps
              </small>
              <button
                className={"stageChip enlarge " + (fold ? "active" : "")}
                title={fold ? "展开时间线" : "放大预览，收起时间线"}
                onClick={() => foldBottom(!fold)}
              >
                {fold ? <Minimize2 /> : <Expand />}
                <span>{fold ? "恢复布局" : "放大预览"}</span>
              </button>
              <button
                className={"stageChip " + (proxy ? "active" : "")}
                title="高分辨率视频使用本地代理"
                aria-pressed={proxy}
                onClick={() => setProxy(!proxy)}
              >
                <Cpu />
                <span>代理{Object.keys(files).length || ""}</span>
              </button>
              <button
                className={"stageChip " + (safe ? "active" : "")}
                title="安全区参考线"
                aria-pressed={safe}
                onClick={() => setSafe(!safe)}
              >
                <Frame />
                <span>安全区</span>
              </button>
              <button
                className={R ? "active" : ""}
                title={R ? "收起属性区" : "展开属性区"}
                aria-label={R ? "收起属性区" : "展开属性区"}
                onClick={() => {
                  if (innerWidth <= 1080) setDrawerOpen(false);
                  right(R ? 0 : layoutBounds(innerWidth, innerHeight).defaultR || 232);
                }}
              >
                <PanelRight />
              </button>
            </div>
            <div className="viewer" ref={viewer}>
              <Player
                initialFrame={Math.min(firstFrame.current, t.duration - 1)}
                component={Film}
                inputProps={props}
                ref={player}
                fps={fps}
                compositionWidth={t.width}
                compositionHeight={t.height}
                durationInFrames={t.duration}
                style={{ width: "100%", height: "100%" }}
                clickToPlay={false}
                doubleClickToFullscreen={false}
                spaceKeyToPlayOrPause={false}
                loop={!!range}
                inFrame={range?.[0] ?? null}
                outFrame={range ? range[1] - 1 : null}
                moveToBeginningWhenEnded={false}
                errorFallback={({ error }) => <p>{error.message}</p>}
              />
              {t.clips.length === 0 && (
                <div className="viewerEmpty">
                  <strong>空工程画布</strong>
                  <span>从左侧工具轨展开素材或添加文字，拖入时间线即可开始剪辑</span>
                </div>
              )}
            </div>
            <div className="transport">
              <div className="tnum">
                <strong>{clock(frame, fps)}</strong> / {clock(t.duration, fps)}
              </div>
              <div>
                <button title="上一帧" aria-label="上一帧" onClick={() => seek(frame - 1)}>
                  <SkipBack />
                </button>
                <button
                  className="play"
                  title={playing ? "暂停" : "播放"}
                  aria-label={playing ? "暂停" : "播放"}
                  onClick={() => player.current?.toggle()}
                >
                  {playing ? <Pause /> : <Play />}
                </button>
                <button title="下一帧" aria-label="下一帧" onClick={() => seek(frame + 1)}>
                  <SkipForward />
                </button>
              </div>
              <div>
                <button
                  className={range ? "active" : ""}
                  title={
                    range
                      ? `取消循环 · ${range[0]} 至 ${range[1] - 1} 帧`
                      : "循环选中片段或全片 · I 设起点，O 设终点"
                  }
                  onClick={() => {
                    setLoop(
                      range
                        ? undefined
                        : c
                          ? [c.start, c.start + c.duration]
                          : [0, t.duration],
                    );
                    if (!range && c) seek(c.start);
                  }}
                >
                  <Repeat />
                </button>
                <button
                  title="试渲染循环区间或全片"
                  disabled={disabled || !!job}
                  onClick={() => exportJob("preview")}
                >
                  <FilmIcon />
                </button>
                <button
                  title="全屏预览"
                  aria-label="全屏预览"
                  onClick={() => player.current?.requestFullscreen()}
                >
                  <Maximize2 />
                </button>
              </div>
            </div>
            {pair && (
              <div className="compare">
                {(["picture", "audio"] as const).map(kind => <span key={kind}>
                  {kind === "picture" ? "画面" : "声音"}
                  {(["before", "after"] as Side[]).map(side => <button key={side}
                    data-picture={kind === "picture" ? side : undefined}
                    data-audio={kind === "audio" ? side : undefined}
                    aria-pressed={pair[kind] === side}
                    title={`修改${side === "before" ? "前" : "后"} · R${pair[side].timeline.revision}`}
                    onClick={() => switchPair({...pair, [kind]: side})}>
                    {side === "before" ? "前" : "后"} R{pair[side].timeline.revision}
                  </button>)}
                </span>)}
                <button title="返回当前版本" onClick={() => switchPair()}><X /></button>
              </div>
            )}
          </section>
          <div
            className="resize"
            onPointerDown={() =>
              drag((e) => {
                const bounds = layoutBounds(innerWidth, innerHeight);
                right(
                  clamp(
                    innerWidth - e.clientX,
                    innerWidth <= 1180 ? 200 : 232,
                    Math.max(232, bounds.maxR),
                  ),
                );
              })
            }
          />
          <aside
            className="inspector"
            onFocusCapture={(e) => {
              if ((e.target as HTMLElement).closest("fieldset"))
                player.current?.pause();
            }}
          >
            <div className="tabs" role="tablist">
              {["属性", "AI 编辑", "历史版本"].map((s) => (
                <button
                  key={s}
                  role="tab"
                  aria-selected={tab === s}
                  className={tab === s ? "on" : ""}
                  onClick={() => show(s)}
                >
                  {s}
                </button>
              ))}
            </div>
            {tab === "属性" ? (
              chosen.length > 1 ? (
                <BatchInspector
                  key={group.join()}
                  t={t}
                  clips={chosen}
                  disabled={disabled}
                  apply={apply}
                  remove={() => cmd("delete")}
                />
              ) : c ? (
                <Inspector
                  key={c.id}
                  drafts={drafts}
                  replace={() => {
                    replacing(c.id);
                    openDrawer();
                  }}
                  c={c}
                  t={t}
                  frame={frame}
                  patch={patch}
                  range={range}
                  apply={apply}
                  applyVisual={(start, end, values) => apply(
                    [{op: "rangeVisual", id: c.id, start, end, values}],
                    `区间画面 · ${start}–${end - 1} 帧`,
                  )}
                  applyGain={(start, end, gain, rampFrames) =>
                    apply(
                      [{ op: "rangeGain", id: c.id, start, end, gain, rampFrames }],
                      `区间音量 · ${start}–${end - 1} 帧 · ${Math.round(gain * 100)}%`,
                    )
                  }
                  seek={seek}
                  disabled={disabled}
                />
              ) : (
                <div className="pad">
                  <h3>工程信息</h3>
                  <p>
                    {t.width} × {t.height}　{fps} 帧 / 秒
                  </p>
                  <p>
                    {t.tracks.length} 条轨道 · {t.clips.length} 个片段
                  </p>
                  {doc.engine === "remotion" &&
                    !t.clips.some((x) => x.track === "caption") && (
                      <button
                        className="tint"
                        disabled={disabled || !!job}
                        onClick={() => exportJob("separate")}
                      >
                        分离场景和字幕
                      </button>
                    )}
                  <h3>当前画面</h3>
                  {t.clips
                    .filter(
                      (x) => frame >= x.start && frame < x.start + x.duration,
                    )
                    .map((x) => (
                      <button
                        className="preset"
                        key={x.id}
                        onClick={() => choose(x.id)}
                      >
                        {x.name || x.text}
                        <ChevronRight />
                      </button>
                    ))}
                  <p>选择画面或时间线片段，调整属性。</p>
                  <a href={`/#storyboard/${pid}`}>
                    打开分镜 <ChevronRight />
                  </a>
                </div>
              )
            ) : (
              <Records
                t={live}
                c={c}
                ai={tab === "AI 编辑"}
                range={range}
                readonly={disabled || !!drafts.batch}
                bound={doc.aiScope}
                setBound={(aiScope) => setDoc((d) => ({ ...d, aiScope }))}
                frame={frame}
                compare={compare}
                revert={(target) => change("revertai", {target, revision: rev})}
                restore={(n) => {
                  if (confirm(`将第 ${n} 次修订恢复为新版本？`)) {
                    compareRequest.current++;
                    setPair(undefined);
                    setLoop(undefined);
                    if (old) {
                      api("restore", { revision: rev, target: n })
                        .then(update)
                        .catch(error);
                    } else change("restore", { target: n });
                  }
                }}
                notify={notify}
              />
            )}
          </aside>
        </div>
        <div
          className="resize horizontal"
          onPointerDown={() => {
            foldBottom(false);
            drag((e) =>
              bottom(
                clamp(
                  innerHeight - e.clientY,
                  145,
                  layoutBounds(innerWidth, innerHeight).maxB,
                ),
              ),
            );
          }}
        />
        <Tracks
          t={t}
          frame={frame}
          selected={selected}
          picked={picked}
          markers={{
            items: doc.markers ?? [],
            readonly: !!doc.readonly,
            change: async (body) => {
              const { markers } = await api("markers", body);
              setDoc((x) => ({ ...x, markers }));
            },
          }}
          setGroup={setGroup}
          select={choose}
          seek={seek}
          apply={apply}
          snapshot={async ids => {
            const saved = await drafts.flush();
            if (!saved) return [];
            const clips = saved.timeline.clips.filter(x => ids.has(x.id));
            if (clips.length !== ids.size) {
              notify("选中的片段已变化，请重新选择");
              return [];
            }
            return structuredClone(clips);
          }}
          notify={notify}
          cmd={cmd}
          drop={(a, n, tr) => insert(a, false, n, tr)}
          disabled={disabled}
          fold={fold}
          toggle={() => foldBottom(!fold)}
          range={range}
          replay={(x) => compare(x.revision, x, true)}
          compare={old?.timeline.revision}
        />
        {(toast || shown.missing.length > 0 || doc.readonly) && (
          <button
            type="button"
            className="toast"
            role="status"
            aria-live="polite"
            onClick={() => tell("")}
          >
            {toast || doc.readonly || "素材缺失 · " + shown.missing.join("，")}
          </button>
        )}

        {issues.length > 0 && <Issues items={issues} close={() => setIssues([])}
          locate={x => {
            if (!live.clips.some(c => c.id === x.id)) return notify(`「${x.name}」已被删除`);
            reveal(x.id, x.frame);
          }} />}
        {output && (
          <dialog
            className="modal"
            open
            aria-modal="true"
            aria-label={output.includes("/exports/") ? "导出成片预览" : "区间预览"}
            onClick={(e) => {
              if (e.target === e.currentTarget) setOutput("");
            }}
            onCancel={(e) => {
              e.preventDefault();
              setOutput("");
            }}
          >
            <div className="modal-card">
              <div className="line">
                {output.includes("/exports/") ? "已导出 · 待审片" : "区间预览"}
                <button
                  ref={outputCloseRef}
                  type="button"
                  aria-label="关闭预览"
                  onClick={() => setOutput("")}
                >
                  <X />
                </button>
              </div>
              <video controls src={output} />
              <a
                className="primary"
                href={output.includes("/exports/") ? back : output}
                onClick={(e) => { if (output.includes("/exports/")) goBack(e, true); }}
              >
                {output.includes("/exports/") ? "进入审片" : "打开预览文件"}
              </a>
            </div>
          </dialog>
        )}
      </main>
      <Recovery drafts={drafts} doc={doc} />
    </>
  );
}
/** 将初始打开接口的异常转换为清晰的中文提示，避免裸露 Failed to fetch 等英文报错 */
function describeOpenError(err: unknown): { title: string; detail: string } {
  const raw = err instanceof Error ? err.message : String(err || "");
  if (/failed to fetch|networkerror|load failed/i.test(raw)) {
    return {
      title: "无法连接本地工作台服务",
      detail: "请确认本地服务已启动并正常运行，随后点击「重试」或返回「我的作品」重新进入。",
    };
  }
  if (/unexpected token|json/i.test(raw)) {
    return {
      title: "剪辑工程响应异常",
      detail: "服务端返回了无法解析的数据，请点击「重试」或返回「我的作品」重新打开。",
    };
  }
  if (/not found|不存在|404/i.test(raw)) {
    return {
      title: "未找到对应作品",
      detail: `作品「${pid}」不存在或已被移除，请返回「我的作品」重新选择。`,
    };
  }
  if (/[\u4e00-\u9fa5]/.test(raw)) {
    return {
      title: "载入剪辑工程失败",
      detail: raw,
    };
  }
  return {
    title: "载入剪辑工程失败",
    detail: `暂时无法打开作品「${pid}」，请检查本地服务状态后点击「重试」。`,
  };
}

function Bootstrap() {
  const missingProject = !pid.trim();
  const [initial, setInitial] = useState<Doc | null>(null);
  const [loading, setLoading] = useState(!missingProject);
  const [err, setErr] = useState<{ title: string; detail: string } | null>(
    missingProject
      ? {
          title: "未选择作品",
          detail: "请先从「我的作品」选择一部作品进入剪辑台。",
        }
      : null,
  );
  function load() {
    if (!pid.trim()) {
      setLoading(false);
      setErr({
        title: "未选择作品",
        detail: "请先从「我的作品」选择一部作品进入剪辑台。",
      });
      return;
    }
    setLoading(true);
    setErr(null);
    api("open")
      .then((doc) => {
        setInitial(doc);
        setLoading(false);
      })
      .catch((e) => {
        setErr(describeOpenError(e));
        setLoading(false);
      });
  }
  useEffect(() => {
    if (!missingProject) load();
  }, []);
  if (initial) return <App initial={initial} />;
  if (loading) {
    return (
      <div className="bootScreen">
        <div className="bootCard" role="status">
          <div className="bootBadge">
            <Clapperboard />
          </div>
          <h1>正在载入剪辑工程…</h1>
          <p>作品编号：{pid}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="bootScreen">
      <div className="bootCard" role="alert">
        <div className="bootBadge">
          <Clapperboard />
        </div>
        <h1>{err?.title || "无法打开剪辑台"}</h1>
        <p>{err?.detail || "请先从「我的作品」选择一部作品进入剪辑台。"}</p>
        <div className="bootActions">
          <a className="bootPrimary" href="/#videos">
            <ArrowLeft />
            返回我的作品
          </a>
          <button type="button" className="bootSecondary" onClick={load}>
            重试
          </button>
        </div>
      </div>
    </div>
  );
}

const root = createRoot(document.getElementById("root")!);
root.render(<Bootstrap />);
