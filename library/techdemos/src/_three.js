/* 物理示例共用的三维观察台：灯光、阴影、常用形体与位姿同步。 */
import * as THREE from "three";
import { canvas } from "./_kit.js";
export { THREE };
export function view(root, { bg, eye, at = [0, 0, 0], fov = 35, sun = [6, 11, 7], span = 12, floor }) {
  const r = new THREE.WebGLRenderer({ canvas: canvas(root), antialias: true, preserveDrawingBuffer: true }); r.setSize(640, 360, false); r.shadowMap.enabled = true; const scene = new THREE.Scene(); scene.background = new THREE.Color(bg); const cam = new THREE.PerspectiveCamera(fov, 640 / 360, 0.1, 300); cam.position.set(...eye); cam.lookAt(...at); scene.add(new THREE.HemisphereLight("#ffffff", "#8c8078", 1.5)); const l = new THREE.DirectionalLight("#fff3e0", 2.5); l.position.set(...sun); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.normalBias = 0.04; Object.assign(l.shadow.camera, { left: -span, right: span, top: span, bottom: -span, far: 60 }); scene.add(l, l.target);
  const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65, ...o }), add = (geo, c, p = [0, 0, 0], o) => { const m = new THREE.Mesh(geo, c?.isMaterial ? c : mat(c, o)); m.position.set(...p); m.castShadow = m.receiveShadow = true; scene.add(m); return m; }; if (floor) add(new THREE.PlaneGeometry(200, 200), floor).rotation.x = -Math.PI / 2;
  const box = (x, y, z, c, p, o) => add(new THREE.BoxGeometry(x, y, z), c, p, o), ball = (q, c, p, o) => add(new THREE.SphereGeometry(q, 40, 28), c, p, o), cyl = (a, b, h, c, p, o) => add(new THREE.CylinderGeometry(a, b, h, 40), c, p, o); return { r, scene, cam, light: l, mat, add, box, ball, cyl, draw: () => r.render(scene, cam), look: (e, a) => { cam.position.set(...e); cam.lookAt(...a); } };
}
/** 固定步长推进物理：fixed(1/60, fn)(t) */
export const fixed = (dt, fn) => { let n = 0; return (t) => { while ((n + 1) * dt <= t + 1e-6) fn(n++ * dt, dt); }; };
export const label = (root, html, css) => { const e = document.createElement("div"); e.style.cssText = "position:absolute;font-weight:900;" + css; e.innerHTML = html; root.append(e); return e; };
