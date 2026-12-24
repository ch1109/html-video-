/** 自定义参数：表单、读取、图片。只画后端清单里列出的参数，清单里没有的就是做不到。 */
import { esc } from "./look-api.js";

const MAX_EDGE = 1920;

/** 换上统一测试内容；与后端 test_params 同一规则：数字没给就归零，不让旧数字配上新文案。 */
export function testValue(p, t) {
  const x = t && p.role ? t.text[p.role] : undefined;
  if (p.type === "number") return t && p.role && "max" in p ? Math.min(p.max, Math.max(p.min, typeof x === "number" ? x : 0)) : null;
  return x ? String(x).slice(0, p.max || 200) : t && p.role === "quote" ? "" : null;
}

/** 取色器只认六位色值，#fff 直接填会显示成黑色 */
const hex6 = (v) => (/^#[0-9a-f]{3}$/i.test(v) ? "#" + [...v.slice(1)].map((c) => c + c).join("") : v);

function field(p, v) {
  const id = `lp-${p.key}`, label = `<label for="${id}">${esc(p.label)}</label>`;
  if (p.type === "choice") return `<div>${label}<select id="${id}" name="${p.key}">${Object.entries(p.options).map(([k, n]) => `<option value="${k}"${k === v ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></div>`;
  if (p.type === "number") return p.max > 100 ? `<div>${label}<input id="${id}" type="number" name="${p.key}" min="${p.min}" max="${p.max}" step="${p.step}" value="${v}"></div>`
    : `<div>${label}<span class="lk-range"><input id="${id}" type="range" name="${p.key}" min="${p.min}" max="${p.max}" step="${p.step}" value="${v}"><output for="${id}">${v}</output></span></div>`;
  if (p.type === "color") return `<div>${label}<span class="lk-color"><input id="${id}" type="color" name="${p.key}" value="${esc(hex6(v))}"><output for="${id}">${esc(v)}</output></span></div>`;
  if (p.type === "image") return `<div><span class="lk-file"><input id="${id}" class="sr-only" type="file" name="${p.key}" accept="image/png,image/jpeg,image/webp"><label for="${id}">换${esc(p.label)}</label><button type="button" class="lk-link" data-clear="${p.key}"${v ? "" : " hidden"}>用回示例图</button></span></div>`;
  return p.multiline || (p.max || 0) > 40 ? `<div class="wide">${label}<textarea id="${id}" name="${p.key}" rows="${p.multiline ? 5 : 2}" maxlength="${p.max}">${esc(v)}</textarea></div>` : `<div>${label}<input id="${id}" name="${p.key}" maxlength="${p.max}" value="${esc(v)}"></div>`;
}

/** 读成 data URL，长边压到 1920，不放大 */
async function readImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("这张图片读不出来，换一张 PNG、JPG 或 WebP")); i.src = url; });
    const k = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight)), cv = document.createElement("canvas");
    cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
    return cv.toDataURL("image/jpeg", 0.88);
  } finally { URL.revokeObjectURL(url); }
}

/** 参数面板。返回 {values(), changed(), set(values)}；onChange(values, changed) 在每次改动后触发。 */
export function paramPanel(host, live, { onChange, onError }) {
  const params = live.params, base = Object.fromEntries(params.map((p) => [p.key, p.default ?? ""]));
  let now = { ...base }, sec = live.duration;
  const min = Math.max(1, Math.round(live.duration * 0.5)), max = Math.min(60, Math.round(live.duration * 3));
  function draw() {
    const groups = [["文字", ["text"]], ["颜色", ["color"]], ["图片", ["image"]], ["画面设置", ["number", "choice"]]];
    host.innerHTML = `<form class="lk-params">${groups.map(([n, types]) => { const rows = params.filter((p) => types.includes(p.type)); return rows.length ? `<fieldset><legend>${n}</legend>${rows.map((p) => field(p, now[p.key])).join("")}</fieldset>` : ""; }).join("")}
      <fieldset><legend>时长</legend><div><label for="lp-sec">总时长（秒），动作等比变快或变慢</label><span class="lk-range"><input id="lp-sec" type="range" name="_duration" min="${min}" max="${max}" step="0.5" value="${sec}"><output for="lp-sec">${sec}</output></span></div></fieldset></form>`;
  }
  const changed = () => Object.fromEntries(Object.entries(now).filter(([k, v]) => v !== base[k]));
  const tell = () => onChange(now, changed(), sec === live.duration ? null : sec);
  host.addEventListener("submit", (e) => e.preventDefault());
  host.addEventListener("input", async (e) => {
    const el = e.target, p = params.find((x) => x.key === el.name);
    if (el.name === "_duration") { sec = Number(el.value); el.parentElement.querySelector("output").textContent = sec; return tell(); }
    if (!p) return;
    if (p.type === "image") {
      if (!el.files[0]) return;
      try { now = { ...now, [p.key]: await readImage(el.files[0]) }; host.querySelector(`[data-clear="${p.key}"]`).hidden = false; } catch (x) { el.value = ""; return onError(x.message); }
    } else {
      now = { ...now, [p.key]: p.type === "number" ? Number(el.value) : el.value };
      const out = el.parentElement.querySelector("output"); if (out) out.textContent = el.value;
    }
    tell();
  });
  host.addEventListener("click", (e) => {
    const k = e.target.dataset.clear;
    if (!k) return;
    now = { ...now, [k]: "" }; e.target.hidden = true; host.querySelector(`[name="${k}"]`).value = ""; tell();
  });
  draw();
  return {
    values: () => now, changed, get duration() { return sec === live.duration ? null : sec; },
    set(v, d) { now = { ...base, ...v }; sec = d || live.duration; draw(); tell(); },
  };
}
