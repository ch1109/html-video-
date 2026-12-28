import { editorShortcut } from "./shortcuts";
import { useMarkers, type MarkerStore } from "./markers";
import { cloneClips } from "./clipboard";
import { Ripple } from "./ripple";
import { catalog } from "./motion";
import React, { memo, useEffect, useRef, useState } from "react";
import {
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Volume2,
  VolumeX,
  Scissors,
  Copy,
  ClipboardPaste,
  CopyPlus,
  Trash2,
  Magnet,
  Link2,
  Minus,
  Plus,
  ChevronsLeftRight,
  UnfoldVertical,
  ArrowUp,
  ArrowDown,
  PanelBottomClose,
  PanelBottomOpen,
  Layers,
} from "lucide-react";
import {
  clamp,
  file,
  type Clip,
  type Timeline,
  type Track,
  type Change,
} from "./composition";
import {
  clock,
  media,
  drag,
  recall,
  remember,
  type Asset,
  type Op,
} from "./api";
// 与 editor.css 中 .tracklabel 宽度与起始安全偏移保持严格一致，确保播放头竖线与标尺零偏差对齐
const label = 166;
const gutter = 10;
// 纯音频轨道集合：仅显示静音与锁定，绝不出现视觉眼睛图标
const AUDIO_TRACKS = new Set(["voice", "music", "sfx"]);
// 空工程默认展示的核心引导轨道，其余空白轨自动折叠释放检视器空间
const STARTER_TRACKS = new Set(["video", "voice", "caption"]);
// 专业剪辑台等宽轨道代号（对齐 proto_03 暗房轨道头风格）
const TRACK_CODES: Record<string, string> = {
  video: "V1",
  overlay: "V2",
  motion: "FX",
  title: "T1",
  caption: "T2",
  voice: "A1",
  music: "A2",
  sfx: "A3",
};
export const Art = memo(function Art({
  src,
  wave = false,
  offset = 0,
  duration = 0,
  fps = 30,
  width = 100,
}: {
  src: string;
  wave?: boolean;
  offset?: number;
  duration?: number;
  fps?: number;
  width?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let active = true;
    const ctx = ref.current!.getContext("2d")!,
      w = ctx.canvas.width,
      h = ctx.canvas.height;
    ctx.clearRect(0, 0, w, h);
    media(src, wave ? "wave" : "strip")
      .then((data) => {
        if (!active) return;
        const n = data.seconds * fps;
        const time = (i: number) => (offset + ((duration || n) * i) / w) / n;
        if (wave) {
          const a = data.peaks;
          // 温润松烟绿音频波形，摒弃刺眼荧光薄荷青
          ctx.fillStyle = "#6FB897";
          for (let x = 0; x < w; x += 3) {
            const start = Math.floor(time(x) * a.length),
              end = Math.ceil(time(x + 3) * a.length);
            const level = (Math.max(...a.slice(start, end), 1) * h) / 108;
            ctx.fillRect(x, (h - level) / 2, 2, Math.max(2, level));
          }
        } else {
          const img = new Image();
          img.onload = () => {
            if (!active) return;
            const size = (h * 96) / 54;
            for (let x = 0; x < w; x += size)
              ctx.drawImage(
                img,
                Math.min(23, Math.floor(time(x) * 24)) * 96,
                0,
                96,
                54,
                x,
                0,
                size,
                h,
              );
          };
          img.src = file(data.src);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [src, wave, width, offset, duration, fps]);
  return (
    <canvas ref={ref} width={clamp(Math.ceil(width), 1, 12000)} height="44" />
  );
});
type Props = {
  t: Timeline;
  frame: number;
  selected: string;
  /** Multi-selection. The first ID is the primary clip. */
  picked: Set<string>;
  setGroup: (ids: string[]) => void;
  select: (s: string) => void;
  seek: (f: number) => void;
  apply: (o: Op[], n: string, next?: string) => void;
  snapshot: (ids: Set<string>) => Promise<Clip[]>;
  notify: (message: string) => void;
  cmd: (s: string) => void;
  drop: (asset: Asset, start: number, track: string) => void;
  disabled: boolean;
  fold: boolean;
  toggle: () => void;
  compare?: number;
  range?: [number, number];
  replay: (x: Change) => void;
  markers: MarkerStore;
};
export function Tracks({
  t,
  frame,
  selected,
  picked,
  setGroup,
  select,
  seek,
  apply,
  cmd,
  snapshot,
  notify,
  drop,
  disabled,
  fold,
  toggle,
  compare,
  replay,
  range,
  markers: store,
}: Props) {
  const [zoom, setZoom] = useState(() => recall<number>("zoom", 1)),
    [snap, setSnap] = useState(true),
    [size, setSize] = useState(innerWidth - label - gutter - 20),
    [ghosts, setGhosts] = useState<Map<string, Clip>>(),
    [box, setBox] = useState<React.CSSProperties>(),
    [linked, setLinked] = useState(true),
    [showEmpty, setShowEmpty] = useState(false);
  useEffect(() => remember("zoom", zoom), [zoom]);
  const ref = useRef<HTMLDivElement>(null),
    bar = useRef<HTMLDivElement>(null);
  const { fps, duration } = t;
  const markers = useMarkers(frame, duration, fps, seek, store);
  const k = Math.max(0.04, (zoom * (size - 24)) / duration),
    width = Math.max(size, Math.ceil(duration * k + 24)),
    unit =
      [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800].find(
        (s) => s * fps * k > 68,
      ) || 3600;
  useEffect(() => {
    const observer = new ResizeObserver(() =>
      setSize(Math.max(200, ref.current!.clientWidth - label - gutter)),
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const el = ref.current!;
    if (frame * k > el.scrollLeft + size || frame * k < el.scrollLeft)
      el.scrollLeft = Math.max(0, frame * k - size * 0.2);
  }, [frame, k, size]);
  const c = t.clips.find((x) => x.id === selected),
    last =
      t.history?.find((x) => x.revision === compare) ||
      t.history?.findLast((x) => x.source === "ai");
  const point = (x: number) =>
    clamp(
      Math.round((x - bar.current!.getBoundingClientRect().left) / k),
      0,
      duration - 1,
    );
  function scrub(e: React.PointerEvent) {
    e.preventDefault();
    seek(point(e.clientX));
    drag((ev) => seek(point(ev.clientX)));
  }
  const ghost = ghosts?.values().next().value;
  function pick(ids: string[]) {
    setGroup(ids);
    select(ids[0] || "");
  }
  function marquee(e: React.PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault();
    const { clientX: x, clientY: y } = e;
    const items = Array.from(ref.current!.querySelectorAll<HTMLElement>(".lane .clip"),
      el => ({ id: el.dataset.id!, rect: el.getBoundingClientRect() }));
    let hits: string[] | undefined;
    drag(ev => {
      const left = Math.min(x, ev.clientX), top = Math.min(y, ev.clientY);
      const width = Math.abs(x - ev.clientX), height = Math.abs(y - ev.clientY);
      if (!hits && width + height < 4) return;
      setBox({ left, top, width, height });
      hits = items.filter(({rect}) => rect.right >= left && rect.left <= left + width &&
        rect.bottom >= top && rect.top <= top + height).map(item => item.id);
    }, () => {
      setBox(undefined);
      if (hits) pick(e.shiftKey ? [...new Set([...picked, ...hits])] : hits);
      else {
        pick([]);
        seek(point(x));
      }
    }, () => setBox(undefined));
  }
  function locked(x: Clip) {
    return x.locked || t.tracks.find(tr => tr.id === x.track)?.locked;
  }
  function move(e: React.PointerEvent, b: Clip, mode: string) {
    e.preventDefault();
    e.stopPropagation();
    if (e.shiftKey && mode === "move") {
      pick(picked.has(b.id) ? [...picked].filter(id => id !== b.id) : [b.id, ...picked]);
      return;
    }
    const batch = mode === "move" && picked.has(b.id) && picked.size > 1;
    if (!batch || disabled || locked(b)) pick([b.id]);
    const outside = frame < b.start || frame >= b.start + b.duration;
    if (disabled || locked(b)) {
      if (outside) seek(b.start);
      return;
    }
    // Freeze the same playhead used by the snap calculation until release.
    seek(frame);
    const targets = [b];
    if (batch) {
      for (const x of t.clips) {
        if (x !== b && picked.has(x.id) && !locked(x)) targets.push(x);
      }
    }
    const groups = new Set(targets.map(x => x.group).filter(Boolean));
    if (mode === "move" && linked && groups.size) {
      for (const x of t.clips) {
        if (!x.group || !groups.has(x.group)) continue;
        if (locked(x) || x.fieldLocks?.includes("timing")) {
          notify("关联片段或时间已锁定，未移动整组");
          return;
        }
        if (!targets.includes(x)) targets.push(x);
      }
    }
    const moving = new Set(targets.map(x => x.id));
    const earliest = Math.min(...targets.map(x => x.start));
    let preview = new Map<string, Clip>();
    const origin = e.clientX;
    let next: Clip | undefined;
    const stops = [
      0,
      frame,
      ...t.clips
        .filter((x) => !moving.has(x.id))
        .flatMap((x) => [x.start, x.start + x.duration]),
    ];
    drag(
      (ev) => {
        const dx = ev.clientX - origin;
        const track =
          document
            .elementFromPoint(ev.clientX, ev.clientY)
            ?.closest<HTMLElement>("[data-track]")?.dataset.track || b.track;
        if (Math.abs(dx) < 2 && track === b.track && !next) return;
        let delta = Math.round(dx / k);
        if (snap) {
          const diffs = stops.flatMap((s) =>
            (mode === "move"
              ? [0, b.duration]
              : [mode === "right" ? b.duration : 0]
            ).map((n) => s - b.start - n - delta),
          );
          let best = diffs.reduce((a, v) =>
            Math.abs(v) < Math.abs(a) ? v : a,
          );
          if (Math.abs(best * k) < 6) delta += best;
        }
        next = { ...b };
        if (mode === "move") {
          next.start = b.start + Math.max(-earliest, delta);
          if (!batch) next.track = track;
        }
        if (mode === "left") {
          delta = clamp(
            delta,
            -Math.min(
              b.start,
              ["video", "audio", "canvas"].includes(b.kind)
                ? b.offset
                : b.start,
            ),
            b.duration - 1,
          );
          next.start += delta;
          next.duration -= delta;
          next.offset = Math.max(0, b.offset + delta);
        }
        if (mode === "right") next.duration = Math.max(1, b.duration + delta);
        preview = new Map<string, Clip>();
        if (mode === "move") {
          for (const x of targets) {
            preview.set(x.id, { ...x, start: x.start + next.start - b.start });
          }
        }
        preview.set(b.id, next);
        setGhosts(preview);
      },
      () => {
        setGhosts(undefined);
        if (!next) {
          if (outside) seek(b.start);
          if (batch) pick([b.id]);
          return;
        }
        if (mode === "move" && next.start === b.start && next.track === b.track) return;
        const ops: Op[] = mode === "move"
          ? Array.from(preview.values(), ({ id, start, track }) => ({ op: "move", id, start, track }))
          : [{ op: "trim", id: b.id, start: next.start, end: next.start + next.duration }];
        const action = mode === "move" ? "移动" : "裁剪";
        apply(ops, ops.length > 1
          ? `移动 ${ops.length} 个片段`
          : `${action} · ${b.name || b.text || "片段"}`);
      },
      () => setGhosts(undefined),
    );
  }
  const [buffer, setBuffer] = useState<Clip[]>([]);
  function paste(source: Clip[], at: number) {
    if (!source.length || disabled) return;
    const blocked = t.tracks.find(tr => tr.locked && source.some(x => x.track === tr.id));
    if (blocked) return notify(`${blocked.name}轨已锁定，未粘贴任何片段`);
    const clips = cloneClips(source, at);
    apply(clips.map(clip => ({ op: "add", clip })), `粘贴 ${clips.length} 个片段`, clips[0].id);
  }
  async function command(action: string) {
    if (disabled) return;
    if (action === "paste") return paste(buffer, frame);
    if (action !== "copy" && action !== "duplicate") return cmd(action);
    if (!picked.size) return;
    const source = await snapshot(picked);
    if (!source.length) return;
    if (action === "duplicate") {
      paste(source, Math.max(...source.map(x => x.start + x.duration)));
    } else {
      setBuffer(source);
      notify(`已复制 ${source.length} 个片段，移动播放头后粘贴`);
    }
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (disabled) return;
      const action = editorShortcut(e);
      if ((action === "copy" && picked.size && !window.getSelection()?.toString()) ||
          (action === "paste" && buffer.length)) {
        e.preventDefault();
        void command(action);
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });
  const controls = [
    ["split", "分割", Scissors],
    ["copy", "复制", Copy],
    ["paste", "粘贴", ClipboardPaste],
    ["duplicate", "紧接复制", CopyPlus],
    ["delete", "删除", Trash2],
    ["lock", c?.locked ? "解锁" : "锁定", c?.locked ? Lock : Unlock],
  ] as const;
  // 按当前工程实际片段动态计算空白轨道，默认折叠以释放垂直检视器空间
  const renderedClips = t.clips.map((x) => ghosts?.get(x.id) ?? x);
  const occupiedTracks = new Set(renderedClips.map((x) => x.track));
  const hasAnyClips = renderedClips.length > 0;
  const isEmptyTrack = (tr: Track) =>
    !occupiedTracks.has(tr.id) &&
    !tr.locked &&
    !tr.muted &&
    !tr.hidden &&
    (hasAnyClips || !STARTER_TRACKS.has(tr.id));
  const emptyTracks = t.tracks.filter(isEmptyTrack);
  const visibleTracks = showEmpty
    ? t.tracks
    : t.tracks.filter((tr) => !isEmptyTrack(tr));
  const dense = visibleTracks.length >= 5;
  return (
    <section
      className={"timeline " + (fold ? "fold" : "") + (dense ? " dense" : "")}
      onDragOver={(e) => {
        // 拖入素材靠近时间线时自动展开空白轨，方便落入任意轨道
        if (
          !showEmpty &&
          emptyTracks.length > 0 &&
          e.dataTransfer.types.includes("application/avs")
        ) {
          setShowEmpty(true);
        }
      }}
    >
      {markers.panel}
      {box && <div className="selectionBox" style={box} />}
      <div className="toolbar">
        {controls.map(([action, name, Icon]) => (
          <button
            key={action}
            title={name}
            disabled={
              (action === "paste" ? !buffer.length : !c) ||
              disabled ||
              (action === "split" && c &&
                !(frame > c.start && frame < c.start + c.duration))
            }
            onClick={() => void command(action)}
          >
            <Icon />
            {action !== "duplicate" && name}
          </button>
        ))}
        {c && <Ripple key={`${t.revision}:${c.id}`} t={t} clip={c}
          disabled={disabled || picked.size > 1} apply={apply} />}
        <i />
        <button
          className={snap ? "active" : ""}
          aria-pressed={snap}
          title="移动或裁剪时吸附到播放头和其他片段边界"
          onClick={() => setSnap(!snap)}
        >
          <Magnet />
          吸附
        </button>
        <button
          className={linked ? "active" : ""}
          aria-pressed={linked}
          title="关联的片段一起移动"
          onClick={() => setLinked(!linked)}
        >
          <Link2 />
          关联
        </button>
        <span className="spacer" />
        {ghost ? (
          <small className="timing active">
            {clock(ghost.start, fps)} –{" "}
            {clock(ghost.start + ghost.duration, fps)} · {ghost.duration} 帧
          </small>
        ) : picked.size > 1 ? (
          <small className="timing">已选 {picked.size} 个 · 锁定片段不移动、不删除</small>
        ) : range ? (
          <small className="timing active">
            循环 {clock(range[0], fps)} – {clock(range[1] - 1, fps)} · 共 {range[1] - range[0]} 帧
          </small>
        ) : c ? (
          <small className="timing">
            {clock(c.start, fps)} · {c.duration} 帧
          </small>
        ) : null}
        <span className="spacer" />
        {emptyTracks.length > 0 && (
          <button
            type="button"
            className={"emptyTracksBtn " + (showEmpty ? "active" : "")}
            aria-pressed={showEmpty}
            title={
              showEmpty
                ? "收起无片段的空白轨道"
                : `展开全部 ${emptyTracks.length} 条空白轨道`
            }
            onClick={() => setShowEmpty((v) => !v)}
          >
            <Layers />
            {showEmpty
              ? `收起空白轨 (${emptyTracks.length})`
              : `+ 显示空白轨 (${emptyTracks.length})`}
          </button>
        )}
        {markers.button}
        <button title="缩小" onClick={() => setZoom(Math.max(0.5, zoom / 1.5))}>
          <Minus />
        </button>
        <input
          aria-label="时间线缩放"
          type="range"
          min="0.5"
          max="12"
          step="0.1"
          value={zoom}
          onChange={(e) => setZoom(+e.target.value)}
        />
        <button title="放大" onClick={() => setZoom(Math.min(12, zoom * 1.5))}>
          <Plus />
        </button>
        <button title="适应窗口" onClick={() => setZoom(1)}>
          <ChevronsLeftRight />
        </button>
        <button
          title="全屏时间线"
          onClick={(e) =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : e.currentTarget.closest("section")?.requestFullscreen()
          }
        >
          <UnfoldVertical />
        </button>
        <button title={fold ? "展开时间线" : "折叠时间线"} onClick={toggle}>
          {fold ? <PanelBottomOpen /> : <PanelBottomClose />}
        </button>
      </div>
      <div ref={ref} className="scroll">
        <div style={{ width: width + label + gutter, position: "relative" }}>
          <div className="row ruler">
            <div className="tracklabel">{clock(frame, fps)}</div>
            <div
              ref={bar}
              className="bar"
              onPointerDown={scrub}
              style={{ backgroundSize: `${(unit * fps * k) / 5}px 5px` }}
            >
              {Array.from(
                { length: Math.ceil(width / (unit * fps * k)) },
                (_, i) => {
                  const leftPx = unit * i * fps * k;
                  if (i > 0 && leftPx > width - 38) return null;
                  return (
                    <span key={i} style={{ left: leftPx }}>
                      {clock(unit * i * fps, fps).slice(0, 5)}
                    </span>
                  );
                },
              )}
              {range && (
                <div
                  className="rangeHighlight"
                  style={{
                    left: range[0] * k,
                    width: (range[1] - range[0]) * k,
                  }}
                />
              )}
              {last && (
                <div
                  title={`回放 AI 修改 · ${last.note}`}
                  className="changed"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    replay(last);
                  }}
                  style={{
                    left: last.start * k,
                    width: (last.end - last.start) * k,
                  }}
                />
              )}
              {markers.pins(k)}
              <b style={{ left: k * frame }} />
            </div>
          </div>
          {visibleTracks.map((tr) => {
            const idx = t.tracks.indexOf(tr);
            const isAudio = AUDIO_TRACKS.has(tr.id);
            const isEmpty = !occupiedTracks.has(tr.id);
            const rowKind =
              tr.id === "video" || tr.id === "overlay"
                ? "trackVideo"
                : isAudio
                  ? "trackAudio"
                  : "trackText";
            const patch = (p: object, index?: number) =>
              apply(
                [{ op: "track", id: tr.id, patch: p, index }],
                "调整" + tr.name + "轨",
              );
            return (
              <div
                className={`row ${rowKind} ${tr.hidden ? "dim" : ""} ${isEmpty ? "emptyTrack" : ""}`}
                key={tr.id}
                data-track={tr.id}
              >
                <div className="tracklabel">
                  <span className="order">
                    <button
                      title="上移轨道"
                      disabled={!idx || disabled}
                      onClick={() => patch({}, idx - 1)}
                    >
                      <ArrowUp />
                    </button>
                    <button
                      title="下移轨道"
                      disabled={idx === t.tracks.length - 1 || disabled}
                      onClick={() => patch({}, idx + 1)}
                    >
                      <ArrowDown />
                    </button>
                  </span>
                  <span className="trackCode tnum">
                    {TRACK_CODES[tr.id] || tr.id.slice(0, 2).toUpperCase()}
                  </span>
                  <strong>{tr.name}</strong>
                  {/* 语义化轨头控制：视觉轨仅显隐，纯音频轨仅静音；若画面轨曾被静音则保留解除入口 */}
                  {!isAudio && (
                    <button
                      title="显示或隐藏"
                      disabled={disabled}
                      className={tr.hidden ? "active" : ""}
                      onClick={() => patch({ hidden: !tr.hidden })}
                    >
                      {tr.hidden ? <EyeOff /> : <Eye />}
                    </button>
                  )}
                  {(isAudio || (tr.id === "video" && tr.muted)) && (
                    <button
                      disabled={disabled}
                      title="静音"
                      className={tr.muted ? "active" : ""}
                      onClick={() => patch({ muted: !tr.muted })}
                    >
                      {tr.muted ? <VolumeX /> : <Volume2 />}
                    </button>
                  )}
                  <button
                    disabled={disabled}
                    title="锁定轨道"
                    className={tr.locked ? "active" : ""}
                    onClick={() => patch({ locked: !tr.locked })}
                  >
                    {tr.locked ? <Lock /> : <Unlock />}
                  </button>
                </div>
                <div
                  className="lane"
                  title="拖动空白处框选，Shift 点击增减选择。批移保留原轨道，跳过锁定片段。"
                  onPointerDown={marquee}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const a = e.dataTransfer.getData("application/avs");
                    if (a) drop(JSON.parse(a), point(e.clientX), tr.id);
                  }}
                >
                  {renderedClips
                    .filter((x) => x.track === tr.id)
                    .map((x) => (
                      <div
                        key={x.id}
                        data-id={x.id}
                        title={`${x.name || x.text} · ${x.duration} 帧`}
                        onPointerDown={(e) => move(e, x, "move")}
                        className={`clip ${x.kind} ${picked.has(x.id) ? "selected" : ""}`}
                        style={{
                          left: x.start * k,
                          width: Math.max(2, x.duration * k - 1),
                        }}
                      >
                        {x.src &&
                          ["video", "canvas", "audio"].includes(x.kind) && (
                            <Art
                              src={x.src}
                              wave={x.kind === "audio"}
                              offset={x.offset}
                              duration={x.duration}
                              fps={fps}
                              width={x.duration * k}
                            />
                          )}
                        {x.src && x.kind === "image" && (
                          <div
                            className="tile"
                            style={{ backgroundImage: `url("${file(x.src)}")` }}
                          />
                        )}
                        <span>
                          {x.locked && <Lock />}
                          {x.text || x.name}
                        </span>
                        {x.transition && (
                          <button
                            className="cutMarker"
                            title={`${catalog.transition[x.transition as keyof typeof catalog.transition]} · ${x.transitionFrames} 帧`}
                            style={{
                              width: Math.max(
                                18,
                                (x.transitionFrames || 0) * k,
                              ),
                            }}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              select(x.id);
                              seek(
                                x.start + Math.floor(x.transitionFrames! / 2),
                              );
                            }}
                          >
                            ◀▶
                          </button>
                        )}
                        {Object.values(x.keyframes || {})
                          .flat()
                          .map(
                            (pt, i) =>
                              pt.frame >= 0 &&
                              pt.frame < x.duration && (
                                <b key={i} style={{ left: k * pt.frame }} />
                              ),
                          )}
                        <div
                          className="edge left"
                          onPointerDown={(e) => move(e, x, "left")}
                        />
                        <div
                          className="edge right"
                          onPointerDown={(e) => move(e, x, "right")}
                        />
                      </div>
                    ))}
                </div>
              </div>
            );
          })}
          <div className="head" style={{ left: label + gutter + frame * k }} />
        </div>
      </div>
    </section>
  );
}
