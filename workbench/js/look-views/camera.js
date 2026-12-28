/** 看镜头：起止两个画面，加一张俯视示意，说明动的是机位、焦点还是主体。示意按类型画，不是测出来的轨迹。 */
import { esc } from "../look-api.js";
import { freeze, player, settle } from "./kit.js";

export const ready = (item) => Boolean(item?.videoUrl);
const R = 62, X = 120, Y = 88;
/** 每种运动：k 从 0 到 1，返回机位位置、朝向、视角宽、焦点距离、主体位置 */
const MOVE = {
  orbit: (k) => { const a = Math.PI * (0.5 + k); return { x: X + R * Math.cos(a), y: Y + R * Math.sin(a), look: [X, Y] }; },
  push: (k) => ({ x: X, y: 168 - 44 * k, look: [X, Y] }), pull: (k) => ({ x: X, y: 124 + 44 * k, look: [X, Y] }),
  truck: (k) => ({ x: 70 + 100 * k, y: 150, look: [70 + 100 * k, Y] }), pan: (k) => ({ x: X, y: 160, look: [70 + 100 * k, Y - 10] }),
  zoom: (k) => ({ x: X, y: 160, look: [X, Y], wide: 0.46 - 0.3 * k }), focus: (k) => ({ x: X, y: 168, look: [X, Y], focal: 50 + 74 * k }),
  static: (k) => ({ x: X, y: 160, look: [X, Y], who: [80 + 80 * k, Y] }),
};
const PATH = { orbit: `M${X} ${Y + R}A${R} ${R} 0 0 1 ${X} ${Y - R}`, push: `M${X} 168V124`, pull: `M${X} 124V168`, truck: "M70 150H170", static: `M80 ${Y}H160` };

export function mount(host, { item, profile, base }) {
  const cam = profile.camera, move = cam && MOVE[cam.kind];
  host.innerHTML = `<div data-p></div><div class="lk2-camrow">
      ${freeze(item.videoUrl, 0.03, "开始的画面")}${freeze(item.videoUrl, -0.08, "结束的画面")}
      ${move ? `<figure class="lk2-cam"><svg viewBox="0 0 240 190" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="从上往下看的示意：${esc(cam.name)}">
        <path class="fov" data-fov /><path class="path" stroke-width="1.75" d="${PATH[cam.kind] || ""}"/><line class="focal" data-focal hidden />
        ${cam.kind === "focus" ? `<circle class="who" cx="${X - 16}" cy="118" r="9"/><circle class="who" cx="${X + 16}" cy="46" r="9"/>` : `<circle class="who" data-who cx="${X}" cy="${Y}" r="12"/>`}
        <g data-cam><rect x="-9" y="-7" width="18" height="14" rx="2"/><path d="M-5 -7 L-8 -14 H8 L5 -7Z"/></g></svg>
        <figcaption><strong>${esc(cam.name)}</strong><span>俯视示意，不是实测轨迹</span></figcaption></figure>` : ""}
    </div>${cam?.note ? `<p class="lk2-meta-text">${esc(cam.note)}</p>` : ""}`;
  const span = cam?.moving; // 标过起止就对上时间，否则按整段走
  const draw = (t, total) => {
    base.onTime?.(t, total);
    if (!move) return;
    const [a, b] = span || [0, total], u = Math.min(1, Math.max(0, (t - a) / (b - a || 1))), m = move(u), g = Math.atan2(m.look[1] - m.y, m.look[0] - m.x), w = m.wide || 0.34, L = 150;
    host.querySelector("[data-cam]").setAttribute("transform", `translate(${m.x} ${m.y}) rotate(${g * 180 / Math.PI + 90})`);
    host.querySelector("[data-fov]").setAttribute("d", `M${m.x} ${m.y}L${m.x + L * Math.cos(g - w)} ${m.y + L * Math.sin(g - w)}L${m.x + L * Math.cos(g + w)} ${m.y + L * Math.sin(g + w)}Z`);
    if (m.who) host.querySelector("[data-who]").setAttribute("cx", m.who[0]);
    if (m.focal) { const f = host.querySelector("[data-focal]"); f.removeAttribute("hidden"); Object.entries({ x1: 60, x2: 180, y1: m.y - m.focal, y2: m.y - m.focal }).forEach(([k, x]) => f.setAttribute(k, x)); }
  };
  const p = player(host.querySelector("[data-p]"), { ...base, onTime: draw });
  settle(host);
  host.querySelectorAll("[data-t]").forEach((b) => { b.onclick = () => { p.pause(); const t = Number(b.dataset.t); p.go(t < 0 ? p.total + t : t); }; });
  return () => p.destroy();
}
