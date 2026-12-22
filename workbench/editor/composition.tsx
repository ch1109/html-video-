import {
  Cut,
  Graphic,
  Lettering,
  Overlay,
  motionStyle,
  ease,
  type Motion,
} from "./motion";
import { Freeze } from "remotion";
import React, { useLayoutEffect, useRef } from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  Sequence,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
  delayRender,
  continueRender,
  cancelRender,
  getRemotionEnvironment,
} from "remotion";
export type Point = { frame: number; value: number };
export type Clip = Motion & {
  id: string;
  track: string;
  kind: string;
  start: number;
  duration: number;
  offset: number;
  name?: string;
  locked?: boolean;
  muted?: boolean;
  group?: string;
  src?: string;
  text?: string;
  font?: string;
  fontSrc?: string;
  color?: string;
  shape?: string;
  animation?: string;
  params?: Record<string, string>;
  canvasSrc?: string;
  cue?: number;
  keyframes?: Record<string, Point[]>;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  scale?: number;
  rotation?: number;
  opacity?: number;
  volume?: number;
  fieldLocks?: string[];
  visualRanges?: Record<string, {start: number; end: number; value: number}[]>;
  gainRanges?: {
    start: number; end: number; gain: number;
    ramp?: { start: number; end: number; frames: number; left: number; right: number };
  }[];
  crop?: number;
  fadeIn?: number;
  fadeOut?: number;
  fontSize?: number;
  blur?: number;
};
export type Track = {
  id: string;
  name: string;
  hidden?: boolean;
  locked?: boolean;
  muted?: boolean;
};
export type Change = {
  action?: string;
  revision: number;
  source: string;
  ids: string[];
  start: number;
  end: number;
  note: string;
  at: string;
};
export type Timeline = {
  revision: number;
  fps: number;
  width: number;
  height: number;
  duration: number;
  background: string;
  tracks: Track[];
  clips: Clip[];
  history: Change[];
  undo: number[];
  redo: number[];
};
export type Props = {
  timeline: Timeline;
  canvas?: string;
  canvases?: Record<string, string>;
  missing?: string[];
  files?: Record<string, string>;
  selected?: string;
  safe?: boolean;
  onDrag?: (e: React.PointerEvent, c: Clip, mode: string) => void;
  onText?: (c: Clip) => void;
};
export const file = (s: string) =>
  "/files/" + s.split("/").map(encodeURIComponent).join("/");
// Pinned clips never fall back to the live page.
export const page = (p: { canvas?: string; canvases?: Record<string, string> }, c: Clip) =>
  c.canvasSrc ? p.canvases?.[c.canvasSrc] : p.canvas;
export const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));
export function value(c: Clip, k: string, f: number, d = 0): number {
  const span = c.visualRanges?.[k]?.find(r => r.start <= f && f < r.end);
  if (span) return span.value;
  const a = c.keyframes?.[k];
  if (!a?.length) return Number(c[k as keyof Clip] ?? d);
  const i = a.findIndex((x) => x.frame >= f);
  if (i < 1) return a[i < 0 ? a.length - 1 : 0].value;
  const l = a[i - 1],
    r = a[i];
  const v =
    l.value +
    (r.value - l.value) * ease(c, (f - l.frame) / (r.frame - l.frame));
  return ["opacity", "volume"].includes(k)
    ? clamp(v, 0, 1)
    : ["width", "height", "scale", "blur", "fontSize"].includes(k)
      ? Math.max(0.01, v)
      : v;
}
const sandboxPolicy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:">`;
function RenderFrame({ doc }: { doc: string }) {
  const [handle] = React.useState(() => delayRender("绘制动画帧"));
  useLayoutEffect(() => () => continueRender(handle), [handle]);
  return (
    <iframe
      title="镜头"
      sandbox="allow-scripts"
      srcDoc={doc}
      onLoad={() => continueRender(handle)}
      style={{
        width: "100%",
        height: "100%",
        border: 0,
        pointerEvents: "none",
      }}
    />
  );
}
function Canvas({ html, c }: { html: string; c: Clip }) {
  const iframe = useRef<HTMLIFrameElement>(null),
    f = useCurrentFrame(),
    { fps } = useVideoConfig();
  const time = (c.offset + f) / fps;
  const data = JSON.stringify({ i: c.cue, params: c.params }).replaceAll(
    "<",
    "\\u003c",
  );
  const doc = React.useMemo(
    () =>
      sandboxPolicy +
      html +
      `<script>{const d=${data};Object.assign(cues[d.i],d.params);window.onmessage=e=>{if(e.source===parent&&typeof e.data==='number')window.seekTo(e.data)}}<\/script>`,
    [html, data],
  );
  const send = () => iframe.current?.contentWindow?.postMessage(time, "*");
  useLayoutEffect(send, [time, doc]);
  if (getRemotionEnvironment().isRendering)
    return (
      <RenderFrame
        key={time}
        doc={doc + `<script>window.seekTo(${time})</script>`}
      />
    );
  return (
    <iframe
      title={c.name}
      ref={iframe}
      sandbox="allow-scripts"
      srcDoc={doc}
      onLoad={send}
      style={{
        width: "100%",
        height: "100%",
        border: 0,
        pointerEvents: "none",
      }}
    />
  );
}
function Font({ url, family }: { url: string; family: string }) {
  useLayoutEffect(() => {
    const handle = delayRender("载入字体");
    const face = new FontFace(family, `url(${JSON.stringify(url)})`);
    document.fonts.add(face);
    face
      .load()
      .then(() => continueRender(handle))
      .catch((e) => cancelRender(e));
    return () => {
      document.fonts.delete(face);
    };
  }, [url, family]);
  return null;
}
export function gainAt(c: Clip, frame: number) {
  const span = c.gainRanges?.find(r => r.start <= frame && frame < r.end);
  if (!span) return 1;
  const { ramp, gain } = span;
  if (!ramp) return gain;
  const left = frame - ramp.start, right = ramp.end - 1 - frame;
  const distance = Math.min(left, right);
  if (distance >= ramp.frames) return gain;
  const edge = left < right ? ramp.left : ramp.right;
  return gain + (edge - gain) * (ramp.frames - distance) / (ramp.frames + 1);
}
function fadeAt(c: Clip, frame: number) {
  return Math.min(
    1,
    c.fadeIn ? frame / c.fadeIn : 1,
    c.fadeOut ? (c.duration - frame) / c.fadeOut : 1,
  );
}
export function volumeAt(c: Clip, frame: number) {
  return value(c, "volume", frame, 1) * fadeAt(c, frame) * gainAt(c, frame);
}
// Renderers evaluate variable volume per audio packet. Give each short ramp
// step its own exact trim so a packet cannot carry the previous step over.
function RampAudio({ c, src }: { c: Clip; src: string }) {
  const cuts = new Set([0, c.duration]);
  for (const span of c.gainRanges || []) {
    if (!span.ramp) continue;
    for (let i = 0; i <= span.ramp.frames; i++) {
      cuts.add(Math.min(span.end, span.start + i));
      cuts.add(Math.max(span.start, span.end - i));
    }
  }
  const points = [...cuts].sort((a, b) => a - b);
  return <>{points.slice(1).map((end, i) => {
    const start = points[i];
    return <Sequence layout="none" key={start} from={start} durationInFrames={end - start}>
      <Audio src={src} trimBefore={c.offset + start} volume={f => volumeAt(c, start + f)} />
    </Sequence>;
  })}</>;
}
function Layer({ c, p, tr }: { c: Clip; p: Props; tr: Track }) {
  const f = useCurrentFrame();
  const config = useVideoConfig();
  return <LayerFrame c={c} p={p} tr={tr} f={f} config={config} />;
}

// The offline layout checker supplies the same frame and preloads fonts itself.
export function LayerFrame({ c, p, tr, f, config, fontsLoaded }: {
  c: Clip; p: Props; tr: Track; f: number;
  config: Pick<Timeline, "fps" | "width" | "height">; fontsLoaded?: boolean;
}) {
  const { fps, width, height } = config,
    v = (k: string, d = 0) => value(c, k, f, d);
  const render = getRemotionEnvironment().isRendering;
  const url = (ref: string) =>
    render ? staticFile(p.files![ref]) : file(p.files?.[ref] || ref);
  const src = c.src ? url(c.src) : "",
    missing = !!c.src && p.missing?.includes(c.src);
  const sound = {
    src,
    trimBefore: c.offset,
    muted: !!(tr.muted || c.muted),
    volume: (frame: number) => volumeAt(c, frame),
  };
  const ramped = render && !missing && !sound.muted && c.gainRanges?.some(r => r.ramp);
  if (c.kind === "audio") return missing ? null : ramped ? <RampAudio c={c} src={src} /> : <Audio {...sound} />;
  const t =
      1 -
      Math.pow(
        1 -
          clamp(
            (f + (c.kind === "text" || c.kind === "shape" ? c.offset : 0)) /
              (fps * 0.5),
            0,
            1,
          ),
        3,
      ),
    anim = c.animation;
  const s =
    v("scale", 1) *
    (anim === "zoom"
      ? 0.75 + t * 0.25
      : anim === "pulse"
        ? 1 + 0.05 * Math.sin((2 * Math.PI * (f + c.offset)) / fps)
        : 1);
  const x = v("x"),
    y = v("y") + (anim === "rise" ? (1 - t) * 90 : 0),
    selected = p.selected === c.id;
  const w = v(
      "width",
      c.kind === "shape"
        ? width * 0.23
        : c.kind === "text"
          ? width * 0.9
          : width,
    ),
    h = v(
      "height",
      c.kind === "shape"
        ? width * 0.23
        : c.kind === "text"
          ? v("fontSize", 64) * 1.6
          : height,
    );
  const style: React.CSSProperties = {
    width: "100%",
    height: "100%",
    objectFit: "contain",
    position: "relative",
    pointerEvents: "none",
  };
  const motion = motionStyle(
    { ...c, strength: v("strength", 0.75) },
    f,
    c.duration,
    fps,
  );
  const font = c.fontSrc ? "Edit" + c.id : c.font || "PingFang SC, sans-serif";
  return (
    <div
      data-layer={c.id}
      onDoubleClick={() => p.onText?.(c)}
      onPointerDown={(e) => p.onDrag?.(e, c, "move")}
      style={{
        position: "absolute",
        left: (width - w) / 2 + x,
        top: (height - h) / 2 + y,
        width: w,
        height: h,
        transform: `rotate(${v("rotation")}deg) scale(${s}) ${motion.transform || ""}`,
        cursor: p.onDrag ? "move" : "default",
        outline: selected ? `3px solid #57f3da` : undefined,
      }}
    >
      {ramped && c.kind === "video" && <RampAudio c={c} src={src} />}
      <div
        style={{
          ...style,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          opacity:
            Number(motion.opacity) *
            v("opacity", 1) *
            fadeAt(c, f) *
            (anim === "rise" ? t : 1),
          clipPath:
            motion.clipPath ??
            (!v("crop") && anim !== "wipe"
              ? undefined
              : `inset(${v("crop")}% ${anim === "wipe" ? (1 - t) * 100 : v("crop")}% ${v("crop")}% ${v("crop")}%)`),
          filter:
            [motion.filter, v("blur") ? `blur(${v("blur")}px)` : null]
              .filter(Boolean)
              .join(" ") || undefined,
        }}
      >
        {missing || c.kind === "pending" ? (
          <div style={{ fontSize: width / 25, color: "white" }}>
            {missing ? "素材丢失" : "制作中"} · {c.name}
          </div>
        ) : c.kind === "canvas" && page(p, c) ? (
          <Canvas html={page(p, c)!} c={c} />
        ) : c.kind === "video" || c.kind === "canvas" ? (
          <OffthreadVideo
            {...sound}
            muted={sound.muted || !!ramped}
            transparent={/\.(webm|mov)$/i.test(src)}
            style={style}
          />
        ) : c.kind === "image" ? (
          <Img src={src} style={style} />
        ) : c.graphic ? (
          <Graphic c={c} f={f} fps={fps} />
        ) : c.kind === "shape" ? (
          <div
            style={{
              width: w,
              height: c.shape === "line" ? h * 0.06 : h,
              background: c.color || "#50dfcb",
              borderRadius: c.shape === "circle" ? "50%" : 0,
            }}
          />
        ) : (
          <div
            style={{
              fontFamily: font,
              fontSize: v("fontSize", 64),
              textAlign: "center",
              fontWeight: c.fontSrc ? 400 : 600,
              color: c.color || "white",
              lineHeight: 1.25,
              whiteSpace: "pre-wrap",
              overflowWrap: "anywhere",
              maxWidth: "100%",
            }}
          >
            {!fontsLoaded && c.fontSrc && !p.missing?.includes(c.fontSrc) && (
              <Font url={url(c.fontSrc)} family={font} />
            )}
            <Lettering c={c} f={f} fps={fps} />
          </div>
        )}
        {c.fx && (
          <Overlay
            c={{ ...c, strength: v("strength", 0.75) }}
            f={f}
            fps={fps}
          />
        )}
      </div>
      {selected &&
        ["scale", "rotation"].map((mode) => (
          <div
            key={mode}
            onPointerDown={(e) => {
              e.stopPropagation();
              p.onDrag?.(e, c, mode);
            }}
            style={{
              position: "absolute",
              width: width * 0.025,
              height: width * 0.025,
              borderRadius: mode === "rotation" ? "50%" : 0,
              right: mode === "rotation" ? "48%" : 0,
              bottom: mode === "rotation" ? 0 : 0,
              cursor: mode === "rotation" ? "grab" : "nwse-resize",
              background: "#51eed2",
              boxShadow: "0 0 0 3px #183936",
            }}
          />
        ))}
    </div>
  );
}
export function Film(p: Props) {
  const t = p.timeline;
  return (
    <AbsoluteFill
      style={{
        background: t.background,
        overflow: "hidden",
        userSelect: "none",
      }}
    >
      {[...t.tracks]
        .reverse()
        .filter((tr) => !tr.hidden)
        .map((tr) =>
          t.clips
            .filter((c) => c.track === tr.id)
            .map((c) => (
              <Sequence
                layout="none"
                key={c.id}
                from={c.start}
                durationInFrames={c.duration}
              >
                {c.transition && c.transition !== "none" ? (
                  <Joined c={c} p={p} tr={tr} />
                ) : (
                  <Layer c={c} p={p} tr={tr} />
                )}
              </Sequence>
            )),
        )}
      {p.safe && (
        <div
          style={{
            position: "absolute",
            inset: "8%",
            pointerEvents: "none",
            border: "3px dashed #ffffffaa",
            boxShadow: "0 0 0 200px #0002",
          }}
        />
      )}
    </AbsoluteFill>
  );
}

// Keep the original sound on its own uninterrupted sequence. The outgoing
// picture holds its last valid frame so a cut never reads beyond its source.
function Joined({ c, p, tr }: { c: Clip; p: Props; tr: Track }) {
  const frame = useCurrentFrame(),
    t = p.timeline,
    prev = t.clips.find((x) => x.id === c.previous),
    n = c.transitionFrames!;
  const visual = { ...tr, muted: true };
  // The outgoing layer runs beyond its clip. Local overrides end at the cut.
  const outgoing = prev && (
    <Layer p={{ ...p, selected: "", onDrag: undefined }} tr={visual} c={{ ...prev, visualRanges: undefined }} />
  );
  return (
    <>
      {c.kind === "video" && !c.muted && !tr.muted && (
        <Layer c={{ ...c, kind: "audio" }} p={p} tr={tr} />
      )}
      {prev && frame < n ? (
        <Cut
          clip={c}
          w={t.width}
          h={t.height}
          a={
            c.transitionMode === "motion" ? (
              <Sequence layout="none" from={n - prev.duration}>
                {outgoing}
              </Sequence>
            ) : (
              <Freeze frame={prev.duration - 1}>{outgoing}</Freeze>
            )
          }
          b={<Layer p={p} tr={visual} c={c} />}
        />
      ) : (
        <Layer c={c} p={p} tr={visual} />
      )}
    </>
  );
}
