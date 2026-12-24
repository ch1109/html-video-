/* R3F 场景外壳：手动推进帧，脚本改状态后等 React 提交完再画。 */
import { useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { Canvas } from "@react-three/fiber";
export const stage = (root, real, Scene, { ui, bg = "#ddd", camera = {}, gl = {}, init = {}, canvas = {}, look } = {}) => new Promise((ok, no) => {
  const box = document.createElement("div"); box.style.cssText = "position:absolute;inset:0;font-weight:900"; root.append(box); let put, st;
  const wait = async (n = 4) => { for (let i = 0; i < n; i++) await new Promise((r) => real.set(r, 0)); };
  function App() { const [v, set] = useState(init); put = set; return <><Canvas shadows dpr={1} frameloop="never" gl={{ antialias: true, preserveDrawingBuffer: true, ...gl }} camera={{ fov: 35, position: [0, 1.5, 8], ...camera }} style={{ position: "absolute", inset: 0 }} onCreated={(s) => { if (look) s.camera.lookAt(...look); st = s; }} {...canvas}><color attach="background" args={[bg]} /><Scene v={v} /></Canvas>{ui?.(v)}</>; }
  createRoot(box, { onUncaughtError: no }).render(<App />);
  (async () => { for (let i = 0; i < 400 && !st; i++) await new Promise((r) => real.set(r, 20)); if (!st) return no(new Error("画布没有就绪")); await wait(10); for (let i = 0; i < 4; i++) { st.advance(0); await wait(4); }
    ok({ set: async (x) => { flushSync(() => put((o) => ({ ...o, ...x }))); await wait(); }, draw: (t) => st.advance(t, true), st, wait }); })().catch(no);
});
export const M = ({ c, r = 0.55, m = 0, ...o }) => <meshStandardMaterial color={c} roughness={r} metalness={m} {...o} />;
export const Sun = ({ p = [4, 7, 5], i = 2.6, s = 7 }) => <><hemisphereLight args={["#ffffff", "#8a7f78", 1.3]} /><directionalLight position={p} intensity={i} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-s} shadow-camera-right={s} shadow-camera-top={s} shadow-camera-bottom={-s} shadow-normalBias={0.03} /></>;
export const Floor = ({ c, y = 0 }) => <mesh rotation-x={-Math.PI / 2} position-y={y} receiveShadow><planeGeometry args={[80, 80]} /><M c={c} r={0.95} /></mesh>;
