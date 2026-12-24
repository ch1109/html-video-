/* Remotion：每条都是真实的 Remotion 合成，由播放器的 Thumbnail 按帧号取画面。 */
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { Thumbnail } from "@remotion/player";
import { AbsoluteFill, Easing, interpolate, Sequence, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { createTikTokStyleCaptions } from "@remotion/captions";
import { getAudioData, visualizeAudio } from "@remotion/media-utils";
import { linearTiming, springTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import { wipe } from "@remotion/transitions/wipe";
import { W, H, D, FPS } from "./_kit.js";

const F = D * FPS, box = { fontFamily: '"Noto Sans SC"', fontWeight: 900 }, clampX = { extrapolateLeft: "clamp", extrapolateRight: "clamp" };
const play = (root, C, props = {}) => { const app = createRoot(root), show = (f) => flushSync(() => app.render(<Thumbnail component={C} inputProps={props} frameToDisplay={f} compositionWidth={W} compositionHeight={H} durationInFrames={F} fps={FPS} style={{ width: W, height: H }} />)); show(0); return (t) => show(Math.min(F - 1, Math.round(t * FPS))); };
export const posters = { 1: 2.2, 2: 1.35, 3: 2.4, 4: 3.4, 5: 4.2 };

// 逐词点亮字幕
const words = [["真正", 300], ["难的", 620], ["不是", 1000], ["开始", 1330], ["而是", 2150], ["第二天", 2520], ["还想", 3120], ["继续", 3520]].map(([text, startMs], i, a) => ({ text: " " + text, startMs, endMs: a[i + 1]?.[1] ?? 4400, timestampMs: startMs, confidence: 1 }));
const { pages } = createTikTokStyleCaptions({ captions: words, combineTokensWithinMilliseconds: 1500 });
function Captions() {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), ms = (f / fps) * 1000;
  return <AbsoluteFill style={{ ...box, background: "linear-gradient(150deg,#23303f,#0e141c)", justifyContent: "center", padding: "0 40px", gap: 26 }}>
    <div style={{ position: "absolute", left: 0, bottom: 0, height: 6, width: (f / F) * W, background: "#ffd400" }} />
    {pages.map((p) => <div key={p.startMs} style={{ display: "flex", gap: 8, whiteSpace: "nowrap" }}>{p.tokens.map((k) => { const on = ms >= k.fromMs && ms < k.toMs, said = ms >= k.fromMs, pop = spring({ frame: f - (k.fromMs / 1000) * fps, fps, config: { damping: 11, stiffness: 220 }, durationInFrames: 10 });
      return <span key={k.fromMs} style={{ position: "relative", fontSize: 50, lineHeight: "82px", padding: "0 10px", color: on ? "#14181d" : said ? "#fff" : "#5d6b7b", background: on ? "#ffd400" : "transparent", borderRadius: 10, transform: `scale(${on ? 1 + 0.13 * pop : 1})`, zIndex: on ? 2 : 1 }}>{k.text.trim()}</span>; })}</div>)}</AbsoluteFill>;
}
export const d1 = (root) => play(root, Captions);

// 三镜头接力
const Shot = ({ bg, ink, big, small, children }) => { const f = useCurrentFrame(), y = interpolate(f, [0, 60], [14, -10]); return <AbsoluteFill style={{ ...box, background: bg, color: ink, overflow: "hidden" }}>{children}<div style={{ position: "absolute", left: 44, bottom: 58, transform: `translateY(${y}px)` }}><div style={{ fontSize: 66, lineHeight: 1.1 }}>{big}</div><div style={{ fontSize: 22, marginTop: 8 }}>{small}</div></div></AbsoluteFill>; };
const Round = ({ x, y, r, c }) => <div style={{ position: "absolute", left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: "50%", background: c }} />;
function Relay() {
  const f = useCurrentFrame(), T = TransitionSeries;
  return <AbsoluteFill><T>
    <T.Sequence durationInFrames={44}><Shot bg="#f6c453" ink="#3a2208" big="出发" small="清晨六点"><Round x={480} y={250} r={120} c="#e4572e" /><div style={{ position: "absolute", left: 330, right: 0, bottom: 0, height: 112, background: "#b63f24" }} /></Shot></T.Sequence>
    <T.Transition presentation={slide({ direction: "from-right" })} timing={springTiming({ config: { damping: 200 }, durationInFrames: 18 })} />
    <T.Sequence durationInFrames={44}><Shot bg="#1f7a6d" ink="#f3ffe9" big="翻山" small="海拔一千二">{[[250, 190, "#2f9c86"], [430, 250, "#14564d"], [560, 170, "#0c3d37"]].map(([x, h, c]) => <div key={x} style={{ position: "absolute", left: x - h, bottom: 0, width: h * 2, height: h, background: c, clipPath: "polygon(50% 0,100% 100%,0 100%)" }} />)}</Shot></T.Sequence>
    <T.Transition presentation={wipe({ direction: "from-top-left" })} timing={linearTiming({ durationInFrames: 18, easing: Easing.inOut(Easing.cubic) })} />
    <T.Sequence durationInFrames={44}><Shot bg="#17264d" ink="#fff" big="到海边" small="天刚好黑"><Round x={500} y={96} r={44} c="#ffeeb8" />{[0, 1, 2, 3].map((i) => <div key={i} style={{ position: "absolute", left: 380 - i * 14, right: 0, bottom: 118 - i * 34, height: 12, borderRadius: 6, background: "#2f4a8c" }} />)}</Shot></T.Sequence>
    <T.Transition presentation={fade()} timing={linearTiming({ durationInFrames: 12 })} />
    <T.Sequence durationInFrames={48}><AbsoluteFill style={{ ...box, background: "#fff", alignItems: "center", justifyContent: "center", fontSize: 60 }}>一天，三个镜头</AbsoluteFill></T.Sequence></T>
    <div style={{ position: "absolute", left: 0, bottom: 0, height: 8, width: (f / (F - 1)) * W, background: "#ff5a36" }} /></AbsoluteFill>;
}
export const d2 = (root) => play(root, Relay);

// 音轨驱动封面：现场合成一段鼓点与和弦，编成 WAV 后按正常流程读取
function song() {
  const sr = 22050, n = sr * D, v = new DataView(new ArrayBuffer(44 + n * 2)), str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))); str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const t = i / sr, b = t % 0.5, h = (t + 0.25) % 0.5, bar = Math.floor(t / 1) % 4, root = [220, 174.6, 261.6, 196][bar]; let x = Math.sin(2 * Math.PI * (48 * b + 9 * (1 - Math.exp(-b * 28)))) * Math.exp(-b * 9) * 0.55 + (Math.random() - 0.5) * Math.exp(-h * 38) * 0.4; [1, 1.26, 1.5, 2, 3, 4.5, 6].forEach((k, j) => { x += Math.sin(2 * Math.PI * root * k * t + j) * 0.075 * Math.exp(-((t % 0.25) * 5)) * (1 + (j > 3 ? 1 : 0)); }); v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32000, true); }
  return URL.createObjectURL(new Blob([v], { type: "audio/wav" }));
}
function Podcast({ audioData }) {
  const frame = useCurrentFrame(), { fps } = useVideoConfig(), v = visualizeAudio({ audioData, frame, fps, numberOfSamples: 128, optimizeFor: "speed" }), n = 72, low = v.slice(0, 3).reduce((a, b) => a + b, 0) / 3;
  return <AbsoluteFill style={{ ...box, background: "#2a1146", color: "#fff" }}><svg width={W} height={H} style={{ position: "absolute" }}><g transform="translate(200 180)">{Array.from({ length: n }, (_, i) => { const m = i < n / 2 ? i : n - 1 - i, h = 5 + Math.min(64, v[1 + m * 2] ** 0.7 * 330 * (0.5 + m / 14)); return <rect key={i} x={-3} y={-(104 + h)} width={6} height={h} rx={3} fill={`hsl(${330 + m * 2.2} 95% 66%)`} transform={`rotate(${(i / n) * 360 + 180 / n})`} />; })}<circle r={86 + Math.min(16, low * 45)} fill="#ff8a3c" /><circle r={58} fill="#ffd9a0" cx={-6} cy={8} /><rect x={-15} y={-42} width={30} height={56} rx={15} fill="#2a1146" /><path d="M-28 -8a28 28 0 0 0 56 0M0 20v22M-17 42h34" fill="none" stroke="#2a1146" strokeWidth={7} strokeLinecap="round" /></g></svg>
    <div style={{ position: "absolute", left: 390, top: 92 }}><div style={{ fontSize: 20, color: "#ffb27a" }}>第 12 期</div><div style={{ fontSize: 44, lineHeight: 1.2, marginTop: 6 }}>夜里<br />谁在工作</div><div style={{ fontSize: 26, marginTop: 18, fontVariantNumeric: "tabular-nums" }}>00:0{(frame / fps).toFixed(1)}</div></div></AbsoluteFill>;
}
export const d3 = async (root) => play(root, Podcast, { audioData: await getAudioData(song()) });

// 代码即画面
const Cards = ({ count, frame, fps }) => { const cols = count < 3 ? count : count < 5 ? 2 : 3, rows = Math.ceil(count / cols), w = Math.min(120, 268 / cols - 10), h = Math.min(140, 268 / rows - 12); return Array.from({ length: count }, (_, i) => { const r = Math.floor(i / cols), inRow = Math.min(cols, count - r * cols), k = spring({ frame, fps, config: { damping: 13 }, durationInFrames: 16 }); return <div key={i} style={{ position: "absolute", width: w, height: h, left: 158 + (i - r * cols - (inRow - 1) / 2) * (w + 10) - w / 2, top: 180 + (r - (rows - 1) / 2) * (h + 12) - h / 2, borderRadius: 12, background: ["#ff6b4a", "#ffc53d", "#36b89c", "#5b7cfa", "#c65bcf"][i], transform: `scale(${0.75 + 0.25 * k})`, color: "#fff", fontSize: 30, display: "flex", alignItems: "center", justifyContent: "center" }}>{i + 1}</div>; }); };
function CodeAsPicture() {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), n = Math.min(5, 1 + Math.floor(f / 22)), mono = { fontFamily: "Menlo,monospace", fontSize: 19, lineHeight: "33px", whiteSpace: "pre", fontWeight: 400 }, flash = interpolate(f % 22, [0, 9], [1, 0], clampX);
  return <AbsoluteFill style={{ ...box, background: "#f4f0e8", flexDirection: "row" }}><div style={{ width: 324, height: H, background: "#1d2230", color: "#d7dcea", padding: "72px 0 0 26px", ...mono }}>{"<"}<span style={{ color: "#7fd1ff" }}>CardWall</span>{"\n  "}<span style={{ color: "#ffb86b" }}>count</span>{"={"}<span style={{ display: "inline-block", width: 34, textAlign: "center", borderRadius: 6, color: "#fff", fontWeight: 700, background: `rgba(255,107,74,${0.35 + flash * 0.65})` }}>{n}</span>{"}\n  "}<span style={{ color: "#ffb86b" }}>gap</span>{"={10}\n/>\n\n"}<span style={{ color: "#77809a" }}>{`frame ${String(f).padStart(3, " ")}`}</span></div><div style={{ position: "relative", flex: 1 }}><Sequence from={(n - 1) * 22} layout="none"><Inner count={n} /></Sequence></div></AbsoluteFill>;
}
const Inner = ({ count }) => { const frame = useCurrentFrame(), { fps } = useVideoConfig(); return <Cards count={count} frame={frame} fps={fps} />; };
export const d4 = (root) => play(root, CodeAsPicture);

// 年度回顾片头
const year = { user: "小林", minutes: 28640, top: [["慢火车", "#ffb703", "#fb8500"], ["旧雨衣", "#8ecae6", "#219ebc"], ["一盏灯", "#ff8fab", "#d6336c"]] };
function Wrapped({ user, minutes, top }) {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), s = (at, damping = 14) => spring({ frame: f - at, fps, config: { damping, stiffness: 130 } }), out = s(66, 200), end = s(70, 18), n = Math.round(interpolate(f, [16, 52], [0, minutes], { ...clampX, easing: Easing.out(Easing.cubic) }));
  return <AbsoluteFill style={{ ...box, background: "#c6f432", color: "#121212", overflow: "hidden" }}>
    {[0, 1, 2].map((i) => <div key={i} style={{ position: "absolute", left: -80, top: -40 + i * 170, width: 820, height: 56, background: ["#ff4d8d", "#5b2be0", "#ff7a1a"][i], transform: `rotate(-9deg) translateX(${(1 - s(i * 4, 20)) * -900}px)` }} />)}
    <div style={{ position: "absolute", left: 40, right: 40, top: 62, padding: "20px 30px 26px", background: "#121212", color: "#c6f432", borderRadius: 22, transform: `translateY(${(1 - s(4)) * 380 - out * 420}px) rotate(${(1 - s(4)) * 8}deg)` }}><div style={{ fontSize: 28, color: "#fff" }}>{user}，这一年你听了</div><div style={{ fontSize: 112, lineHeight: 1.15, fontVariantNumeric: "tabular-nums" }}>{n.toLocaleString("en-US")}</div><div style={{ fontSize: 28, color: "#fff" }}>分钟</div></div>
    <div style={{ position: "absolute", left: 40, top: 40 + (1 - end) * 360, width: 560, height: 280, borderRadius: 22, background: "#121212", color: "#fff", padding: "18px 26px" }}><div style={{ display: "flex", justifyContent: "space-between", fontSize: 24 }}><span>{user}的年度前三</span><span style={{ color: "#c6f432" }}>{minutes.toLocaleString("en-US")} 分钟</span></div>
      {top.map(([name, a, b], i) => { const k = s(76 + i * 5, 11); return <div key={name} style={{ position: "absolute", left: 26 + i * 174, top: 74, width: 160, transform: `scale(${k})` }}><div style={{ height: 142, borderRadius: 14, background: `radial-gradient(circle at ${30 + i * 20}% ${70 - i * 18}%,${a} 0 34%,${b} 35%)` }} /><div style={{ fontSize: 22, marginTop: 8 }}><span style={{ color: "#c6f432" }}>{i + 1}</span> {name}</div></div>; })}</div></AbsoluteFill>;
}
export const d5 = (root) => play(root, Wrapped, year);
