import { useMarkers } from "./markers";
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
  Maximize,
  Scissors,
  Copy,
  ClipboardPaste,
  CopyPlus,
  Trash2,
  Magnet,
  Link2,
  Minus,
  Plus,
  Scan,
  ArrowUp,
  ArrowDown,
  PanelBottomClose,
  PanelBottomOpen,
} from "lucide-react";
import {
  clamp,
  file,
  type Clip,
  type Timeline,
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
const label = 144;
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
          ctx.fillStyle = "#76e3cc";
          for (let x = 0; x < w; x += 3) {
            const start = Math.floor(time(x) * a.length),
              end = Math.ceil(time(x + 3) * a.length);
            const level = (Math.max(...a.slice(start, end), 1) * h) / 105;
            ctx.fillRect(x, (h - level) / 2, 2, level);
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
    <canvas ref={ref} width={clamp(Math.ceil(width), 1, 12000)} height="34" />
  );
});
type Props = {
  t: Timeline;
  frame: number;
  selected: string;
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
};
export function Tracks({
  t,
  frame,
  selected,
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
}: Props) {
  const [zoom, setZoom] = useState(() => recall<number>("zoom", 1)),
    [snap, setSnap] = useState(true),
    [size, setSize] = useState(innerWidth - label - 20),
    [ghosts, setGhosts] = useState<Map<string, Clip>>(),
    [group, setGroup] = useState<string[]>([]),
    [box, setBox] = useState<React.CSSProperties>(),
    [linked, setLinked] = useState(true);
  useEffect(() => remember("zoom", zoom), [zoom]);
  const ref = useRef<HTMLDivElement>(null),
    bar = useRef<HTMLDivElement>(null);
  const { fps, duration } = t;
  const markers = useMarkers(frame, duration, fps, seek);
  const k = Math.max(0.04, (zoom * (size - 24)) / duration),
    width = Math.max(size, Math.ceil(duration * k + 24)),
    unit =
      [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800].find(
        (s) => s * fps * k > 64,
      ) || 3600;
  useEffect(() => {
    const observer = new ResizeObserver(() =>
      setSize(Math.max(200, ref.current!.clientWidth - label)),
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
  const picked = new Set(group[0] === selected ? group : selected ? [selected] : []);
  useEffect(() => {
    setGroup(ids => ids[0] === selected || !ids.length ? ids : []);
  }, [selected]);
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
        if (x.group && groups.has(x.group) && !targets.includes(x) && !locked(x)) targets.push(x);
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
      if (disabled || e.defaultPrevented || e.shiftKey || e.altKey || !(e.ctrlKey || e.metaKey) ||
          document.querySelector("dialog[open], .modal, .recover") ||
          (e.target as HTMLElement)?.closest?.("input,textarea,select,[contenteditable]")) return;
      const key = e.key.toLowerCase();
      if (key === "c" && picked.size && !window.getSelection()?.toString()) {
        e.preventDefault();
        if (!e.repeat) void command("copy");
      } else if (key === "v" && buffer.length) {
        e.preventDefault();
        if (!e.repeat) void command("paste");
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
  return (
    <section className={"timeline " + (fold ? "fold" : "")}>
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
          <small className="timing">已选 {picked.size} 个 · 可复制 · 仅移动未锁定片段</small>
        ) : range ? (
          <small className="timing active">
            循环 {range[0]} – {range[1] - 1} 帧 · 共 {range[1] - range[0]} 帧
          </small>
        ) : c ? (
          <small className="timing">
            {clock(c.start, fps)} · {c.duration} 帧
          </small>
        ) : null}
        <span className="spacer" />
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
          <Scan />
        </button>
        <button
          title="全屏时间线"
          onClick={(e) =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : e.currentTarget.closest("section")?.requestFullscreen()
          }
        >
          <Maximize />
        </button>
        <button title={fold ? "展开时间线" : "折叠时间线"} onClick={toggle}>
          {fold ? <PanelBottomOpen /> : <PanelBottomClose />}
        </button>
      </div>
      <div ref={ref} className="scroll">
        <div style={{ width: width + label, position: "relative" }}>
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
                (_, i) => (
                  <span key={i} style={{ left: unit * i * fps * k }}>
                    {clock(unit * i * fps, fps).slice(0, 5)}
                  </span>
                ),
              )}
              {range && (
                <div
                  style={{
                    position: "absolute",
                    pointerEvents: "none",
                    top: 0,
                    bottom: 0,
                    left: range[0] * k,
                    width: (range[1] - range[0]) * k,
                    background: "#57edd52b",
                    borderInline: "1px solid #57edd5",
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
          {t.tracks.map((tr, idx) => {
            const patch = (p: object, index?: number) =>
              apply(
                [{ op: "track", id: tr.id, patch: p, index }],
                "调整" + tr.name + "轨",
              );
            return (
              <div
                className={"row " + (tr.hidden ? "dim" : "")}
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
                  <strong>{tr.name}</strong>
                  <button
                    title="显示或隐藏"
                    disabled={disabled}
                    onClick={() => patch({ hidden: !tr.hidden })}
                  >
                    {tr.hidden ? <EyeOff /> : <Eye />}
                  </button>
                  <button
                    disabled={disabled}
                    title="静音"
                    className={tr.muted ? "active" : ""}
                    onClick={() => patch({ muted: !tr.muted })}
                  >
                    {tr.muted ? <VolumeX /> : <Volume2 />}
                  </button>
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
                  {t.clips
                    .map((x) => ghosts?.get(x.id) ?? x)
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
          <div className="head" style={{ left: label + frame * k }} />
        </div>
      </div>
    </section>
  );
}
