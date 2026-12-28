import React from "react";
import { Easing, spring, AbsoluteFill } from "remotion";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import { wipe } from "@remotion/transitions/wipe";
import { iris } from "@remotion/transitions/iris";
import { clockWipe } from "@remotion/transitions/clock-wipe";
import { flip } from "@remotion/transitions/flip";
import { cube } from "@remotion/transitions/cube";
import { pushCut } from "@remotion/transitions/push-cut";
import { Lottie } from "@remotion/lottie";
import type { Clip } from "./composition";
import catalog from "./motion.json";
export { catalog };
export type Motion = {
  transition?: string;
  transitionMode?: string;
  transitionFrames?: number;
  previous?: string;
  enter?: string;
  exit?: string;
  loopMotion?: string;
  enterFrames?: number;
  exitFrames?: number;
  period?: number;
  fx?: string;
  strength?: number;
  titleStyle?: string;
  keyword?: string;
  graphic?: string;
  data?: string;
  ease?: string;
  curve?: number[];
  damping?: number;
  stiffness?: number;
};
export const curves: Record<string, string> = {
  linear: "线性",
  in: "加速",
  out: "减速",
  smooth: "平滑",
  bezier: "贝塞尔",
  spring: "弹簧",
};
export function ease(c: Motion, t: number) {
  if (t <= 0 || t >= 1) return Math.max(0, Math.min(1, t));
  switch (c.ease) {
    case "in":
      return t * t * t;
    case "out":
      return 1 - (1 - t) ** 3;
    case "smooth":
      return t * t * (3 - 2 * t);
    case "bezier": {
      const [a, b, d, e] = c.curve || [0.25, 0.1, 0.25, 1];
      return Easing.bezier(a, b, d, e)(t);
    }
    case "spring":
      return spring({
        fps: 60,
        frame: t * 60,
        config: { damping: c.damping ?? 12, stiffness: c.stiffness ?? 140 },
      });
    default:
      return t;
  }
}
export function presentation(id: string, width: number, height: number) {
  switch (id) {
    case "left":
      return slide({ direction: "from-right" });
    case "right":
      return slide({ direction: "from-left" });
    case "up":
      return slide({ direction: "from-bottom" });
    case "down":
      return slide({ direction: "from-top" });
    case "wipe":
      return wipe({ direction: "from-left" });
    case "diagonal":
      return wipe({ direction: "from-top-left" });
    case "curtain":
      return wipe({ direction: "from-top" });
    case "iris":
      return iris({ width, height });
    case "clock":
      return clockWipe({ width, height });
    case "flip":
      return flip();
    case "vertical":
      return flip({ direction: "from-top" });
    case "cube":
      return cube({ direction: "from-right" });
    case "cubeUp":
      return cube({ direction: "from-bottom" });
    case "push":
      return pushCut({ flashOpacity: 0 });
    case "flash":
      return pushCut({ flashOpacity: 1, flashFrames: 6 });
    default:
      return fade();
  }
}
export function Cut({
  clip,
  w,
  h,
  a,
  b,
}: {
  clip: Clip;
  w: number;
  h: number;
  a: React.ReactNode;
  b: React.ReactNode;
}) {
  const n = clip.transitionFrames!;
  return (
    <TransitionSeries>
      <TransitionSeries.Sequence durationInFrames={n}>
        {a}
      </TransitionSeries.Sequence>
      <TransitionSeries.Transition
        timing={linearTiming({
          durationInFrames: n,
          easing: (t) =>
            Math.max(0, Math.min(1, ease(clip, (t * n) / (n - 1)))),
        })}
        presentation={
          presentation(clip.transition!, w, h) as ReturnType<typeof fade>
        }
      />
      <TransitionSeries.Sequence durationInFrames={n}>
        {b}
      </TransitionSeries.Sequence>
    </TransitionSeries>
  );
}
export function motionStyle(
  c: Motion,
  f: number,
  duration: number,
  fps: number,
): React.CSSProperties {
  let transform = "",
    opacity = 1,
    filter = "",
    clipPath = "";
  const phase = (f * 2 * Math.PI) / (c.period || fps * 2),
    sin = Math.sin(phase),
    u = c.strength ?? 0.75;
  function edge(id: string | undefined, progress: number, out = false) {
    if (!id || id === "none" || progress >= 1) return;
    const t = ease({ ...c, ease: c.ease || "out" }, progress),
      r = 1 - t;
    if (id !== "wipe") opacity *= Math.min(1, Math.max(0, t * 1.6));
    switch (id) {
      case "rise":
      case "drop":
        transform += ` translateY(${(id === "rise" ? 1 : -1) * (out ? -1 : 1) * r * 70}%)`;
        break;
      case "left":
      case "right":
        transform += ` translateX(${(id === "left" ? -1 : 1) * r * 100}%)`;
        break;
      case "zoom":
        transform += ` scale(${1 - r * 0.8})`;
        break;
      case "spin":
        transform += ` rotate(${-r * 130}deg) scale(${t})`;
        break;
      case "wipe":
        clipPath = `inset(0 ${Math.max(0, r * 100)}% 0 0)`;
        break;
      case "pop":
        transform += ` scale(${1 - Math.pow(1 - progress, 3) * Math.cos(progress * 10)})`;
        break;
      case "focus":
        filter += ` blur(${Math.abs(r) * 20}px)`;
        break;
      case "fold":
        transform += ` perspective(900px) rotateX(${r * 90}deg)`;
        break;
      case "stretch":
        transform += ` scaleX(${t})`;
        break;
    }
  }
  edge(c.enter, f / (c.enterFrames || Math.round(fps * 0.5)));
  edge(
    c.exit,
    (duration - 1 - f) / (c.exitFrames || Math.round(fps * 0.5)),
    true,
  );
  switch (c.loopMotion) {
    case "pulse":
      transform += ` scale(${1 + sin * 0.07})`;
      break;
    case "float":
      transform += ` translateY(${sin * 5}%)`;
      break;
    case "swing":
      transform += ` rotate(${sin * 9}deg)`;
      break;
    case "rotate":
      transform += ` rotate(${phase}rad)`;
      break;
    case "jitter":
      transform += ` translate(${Math.sin(phase * 17) * 2}%,${Math.cos(phase * 23)}%)`;
      break;
    case "blink":
      opacity *= 0.65 + sin * 0.35;
      break;
    case "orbit":
      transform += ` translate(${sin * 7}%,${Math.cos(phase) * 7}%)`;
      break;
  }
  switch (c.fx) {
    case "fog":
      filter += ` blur(${u * 12}px)`;
      break;
    case "glow":
      filter += ` brightness(${1 + u * 0.22}) drop-shadow(0 0 ${u * 32}px #ffdfa5)`;
      break;
    case "mono":
      filter += ` grayscale(${u}) contrast(${1 + u * 0.3})`;
      break;
    case "warm":
      filter += ` sepia(${u * 0.55}) saturate(${1 + u * 0.52})`;
      break;
    case "cool":
      filter += ` hue-rotate(${u * 35}deg) contrast(${1 + u * 0.35})`;
      break;
    case "sepia":
      filter += ` sepia(${u})`;
      break;
    case "neon":
      filter += ` saturate(${1 + u * 2}) hue-rotate(${u * 65}deg)`;
      break;
    case "negative":
      filter += ` invert(${u})`;
      break;
    case "shake":
      transform += ` scale(${1 + 0.08 * u}) translate(${Math.sin(f * 8) * u * 3}%,${Math.sin(f * 2) * u * 2}%)`;
      break;
    case "flash":
      filter += ` brightness(${1 + Math.max(0, sin) ** 8 * u * 1.5})`;
      break;
    case "glitch":
      if (f % 13 < 4) {
        filter += ` hue-rotate(${130 * u}deg) contrast(${1 + u * 0.7})`;
        transform += ` skewX(${u * Math.cos(f) * 9}deg) translateX(${u * sin * 6}%)`;
      }
      break;
  }
  return {
    transform: transform.trim() || undefined,
    opacity,
    filter: filter.trim() || undefined,
    clipPath: clipPath || undefined,
  };
}
export function Overlay({ c, f, fps }: { c: Motion; f: number; fps: number }) {
  const t = f / fps,
    x = ((t * 0.55) % 1) * 200 - 50,
    opacity = c.strength ?? 0.75;
  const bg: Record<string, string> = {
    leak: `radial-gradient(ellipse at ${30 + 50 * Math.sin(t)}% 5%,#ffcf78da,#ff573642 35%,transparent 70%)`,
    vignette: "radial-gradient(ellipse,transparent 30%,#000e)",
    streak: `linear-gradient(110deg,transparent ${x - 12}%,#fff9 ${x}%,transparent ${x + 12}%)`,
    scan: `repeating-linear-gradient(0deg,#0006 0 2px, transparent 2px 6px)`,
  };
  const id = c.fx || "";
  if (bg[id])
    return (
      <AbsoluteFill
        style={{ opacity, background: bg[id], pointerEvents: "none" }}
      />
    );
  if (!["snow", "spark", "dust"].includes(id)) return null;
  return (
    <svg
      viewBox="0 0 320 180"
      preserveAspectRatio="none"
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        opacity,
        pointerEvents: "none",
      }}
    >
      {Array.from({ length: 65 }, (_, i) => (
        <circle
          key={i}
          cx={(i * 97 + 9 * Math.sin(t + i) + 320) % 320}
          cy={
            (i * 71 +
              1800 +
              (id === "snow" ? 1 : -1) * ((t * (10 + (i % 23))) % 180)) %
            180
          }
          r={(id === "spark" ? 1.4 : 0.8) * (0.7 + Math.sin(t * 2 + i) * 0.45)}
          fill={id === "spark" ? "#ffd875" : "white"}
        />
      ))}
    </svg>
  );
}
export function Lettering({ c, f, fps }: { c: Clip; f: number; fps: number }) {
  const text = c.text || "",
    p = Math.min(1, Math.max(0, f / (c.enterFrames || fps))),
    chars = Array.from(text),
    n = Math.floor(p * chars.length);
  switch (c.titleStyle) {
    case "type":
      return (
        <>
          {chars.slice(0, n).join("")}
          {p < 1 ? "│" : ""}
        </>
      );
    case "counter":
      return (
        <>
          {text.replace(/\d+(?:\.\d+)?/, (x) =>
            (Number(x) * (1 - (1 - p) ** 3)).toFixed(
              Math.min(8, x.split(".")[1]?.length || 0),
            ),
          )}
        </>
      );
    case "highlight": {
      const key = c.keyword || chars.slice(-2).join(""),
        at = text.indexOf(key);
      return at === -1 ? (
        <>{text}</>
      ) : (
        <>
          {text.slice(0, at)}
          <span
            style={{
              background: `linear-gradient(90deg,#ffca50 ${p * 100}%,transparent 0)`,
              color: p > 0.6 ? "#14171c" : undefined,
            }}
          >
            {key}
          </span>
          {text.slice(at + key.length)}
        </>
      );
    }
    case "cascade":
    case "karaoke":
      return (
        <>
          {chars.map((a, i) => {
            const q = Math.max(0, Math.min(1, p * 1.25 - i / chars.length));
            return (
              <span
                key={i}
                style={
                  c.titleStyle === "cascade"
                    ? {
                        display: "inline-block",
                        opacity: Math.min(1, q * 5),
                        transform: `translateY(${Math.max(0, 1 - q * 5)}em)`,
                      }
                    : { color: i < n ? "#ffcb4e" : undefined }
                }
              >
                {a}
              </span>
            );
          })}
        </>
      );
    case "label":
      return (
        <span
          style={{
            background: "#242E36",
            borderRadius: ".2em",
            padding: ".12em .44em",
          }}
        >
          {text}
        </span>
      );
    case "headline":
      return (
        <span
          style={{
            background: "#1F1F22",
            borderLeft: ".16em solid #E05A47",
            padding: ".1em .4em",
          }}
        >
          {text}
        </span>
      );
    case "outline":
      return (
        <span
          style={{
            WebkitTextStroke: ".025em currentColor",
            WebkitTextFillColor: "transparent",
          }}
        >
          {text}
        </span>
      );
    case "gradient":
      return (
        <span
          style={{
            background: "linear-gradient(120deg,#ECEAE4,#E2A857,#E05A47)",
            backgroundClip: "text",
            color: "transparent",
          }}
        >
          {text}
        </span>
      );
    case "underline":
      return (
        <span
          style={{
            background: `linear-gradient(#E05A47,#E05A47) bottom left/${p * 100}% .12em no-repeat`,
          }}
        >
          {text}
        </span>
      );
    default:
      return <>{text}</>;
  }
}
function badge(loading: boolean, color: string) {
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
  const pt = loading
    ? [
        [50, 12],
        [83, 31],
        [83, 69],
        [50, 88],
        [17, 69],
        [17, 31],
        [50, 12],
      ]
    : [
        [17, 51],
        [41, 75],
        [84, 27],
      ];
  const zeros = pt.map(() => [0, 0]);
  return {
    v: "5.7.4",
    w: 100,
    h: 100,
    ip: 0,
    op: 60,
    fr: 30,
    assets: [],
    layers: [
      {
        ty: 4,
        ind: 1,
        ip: 0,
        op: 60,
        st: 0,
        sr: 1,
        ks: {
          a: { k: [50, 50, 0] },
          p: { k: [50, 50, 0] },
          s: { k: [100, 100, 100] },
          o: { k: 100 },
          r: { k: 0 },
        },
        shapes: [
          { ty: "sh", ks: { k: { v: pt, i: zeros, o: zeros, c: false } } },
          {
            ty: "st",
            c: { k: [...rgb, 1] },
            o: { k: 100 },
            w: { k: 9 },
            lc: 2,
            lj: 2,
          },
          {
            ty: "tm",
            s: { k: 0 },
            e: {
              a: 1,
              k: [
                {
                  t: 0,
                  s: [0],
                  o: { x: [0.25], y: [0] },
                  i: { x: [0.5], y: [1] },
                },
                { t: loading ? 54 : 20, s: [100] },
              ],
            },
            o: { k: 0 },
            m: 1,
          },
        ],
      },
    ],
  };
}
export function Graphic({
  c,
  f,
  fps,
  thumb = false,
}: {
  c: Clip;
  f: number;
  fps: number;
  thumb?: boolean;
}) {
  const id = c.graphic,
    color = c.color || "#E05A47",
    p = Math.max(0, Math.min(1, f / (c.enterFrames || fps))),
    t = f / fps;
  const data = (c.data || "24,62,42,88,68")
    .split(/[,，]/)
    .map((x) => Math.max(0, Math.min(100, Number(x) || 0)))
    .slice(0, 24);
  const anim = React.useMemo(() => badge(id === "loading", color), [color, id]);
  if ((id === "check" || id === "loading") && !thumb)
    return (
      <Lottie
        animationData={anim}
        loop={id === "loading"}
        style={{ width: "100%", height: "100%" }}
      />
    );
  if (id === "box" || id === "prism")
    return (
      <div
        style={{
          width: "42%",
          height: "42%",
          position: "relative",
          transformStyle: "preserve-3d",
          transform: `perspective(700px) rotateX(-25deg) rotateY(${25 + t * 52}deg)`,
        }}
      >
        {Array.from({ length: id === "box" ? 6 : 12 }, (_, i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              inset: 0,
              background: color,
              filter: `brightness(${0.48 + i * 0.12})`,
              border: "1px solid #fff7",
              transform:
                id === "box"
                  ? `${i < 4 ? `rotateY(${i * 90}deg)` : `rotateX(${i === 4 ? 90 : -90}deg)`} translateZ(${(c.width || 280) * 0.21}px)`
                  : `rotateY(${i * 30}deg) translateX(75%) scaleX(.28)`,
            }}
          />
        ))}
      </div>
    );
  const d = 160 / data.length,
    number = Math.round(data[0] * p);
  return (
    <svg
      width="100%"
      height="100%"
      viewBox="0 0 180 100"
      fill="none"
      stroke={color}
      strokeWidth={5}
      strokeLinecap="round"
    >
      {id === "bars" ? (
        data.map((v, i) => (
          <rect
            key={i}
            x={10 + i * d}
            y={94 - v * p * 0.88}
            width={d * 0.7}
            height={v * p * 0.88}
            fill={color}
            stroke="none"
            rx={3}
          />
        ))
      ) : id === "trend" ? (
        <polyline
          points={data
            .map(
              (v, i) =>
                `${12 + (156 * i) / Math.max(1, data.length - 1)},${92 - v * 0.85}`,
            )
            .join(" ")}
          pathLength={1}
          strokeDasharray={`${p} 1`}
        />
      ) : id === "meter" ? (
        <>
          <path d="M12 50H168" strokeOpacity={0.25} strokeWidth={15} />
          <path
            d="M12 50H168"
            strokeWidth={15}
            pathLength={100}
            strokeDasharray={`${number} 100`}
          />
        </>
      ) : id === "callout" ? (
        <>
          <path d="M8 88L40 50H167" />
          <circle cx={8} cy={88} r={5} />
          <text x={43} y={39} fontSize={20} fill={color} stroke="none">
            {c.data || "重点标记"}
          </text>
        </>
      ) : id === "arrow" ? (
        <path
          d="M10 80 Q42 7 164 46 L132 17 M164 46 L122 65"
          pathLength={1}
          strokeDasharray={`${p} 1`}
        />
      ) : id === "check" ? (
        <path
          d="M54 50L80 74L125 26"
          pathLength={1}
          strokeDasharray={`${p} 1`}
        />
      ) : id === "radar" ? (
        <>
          <circle cx={90} cy={50} r={45} strokeWidth={2} />
          <circle cx={90} cy={50} r={25} strokeWidth={1} />
          <path d="M90 50V6" transform={`rotate(${t * 150} 90 50)`} />
          <circle cx={108} cy={64} r={3} />
        </>
      ) : (
        <>
          <circle
            cx={90}
            cy={50}
            r={39}
            strokeOpacity={0.18}
            strokeWidth={10}
          />
          <circle
            cx={90}
            cy={50}
            r={39}
            pathLength={100}
            strokeDasharray={`${id === "loading" ? p * 100 : number} 100`}
            transform="rotate(-90 90 50)"
            strokeWidth={10}
          />
          {id !== "loading" && (
            <text
              x={90}
              y={57}
              textAnchor="middle"
              fill={color}
              stroke="none"
              fontSize={21}
            >
              {number}%
            </text>
          )}
        </>
      )}
    </svg>
  );
}
