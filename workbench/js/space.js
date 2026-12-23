/**
 * 作品外壳：一部作品的顶栏（返回、片名、版本、状态、更多）和五个模式。
 * 它在页面内容之外，各页重画时不受影响；换模式时作品、版本和时间点保留。
 */
import { openProjectLook } from "./look-apply.js";
import { escapeHtml as esc } from "./api.js";
import { editNote, ver } from "./words.js";
import { reuseProject } from "./composer.js";

export const WORK_ROUTES = new Set(["brief", "storyboard", "watch"]);
const MODES = { brief: "需求与脚本", storyboard: "分镜", watch: "看片", edit: "剪辑", delivery: "交付" };
const BACK = { videos: "我的作品", tasks: "制作进度", inbox: "首页" };

function activeMode({ route, params }) {
  if (route === "storyboard") return params.step === "script" ? "brief" : "storyboard";
  if (route === "watch") return params.step === "delivery" ? "delivery" : "watch";
  return route;
}

/** 当前停在哪一版、哪一刻：正在看片就取播放器，否则取离开看片时记下的。 */
export function playhead(ctx, pid = ctx.state.activeProjectId) {
  if (ctx.work?.pid === pid) return { v: ctx.work.version(), t: ctx.work.sec() };
  return ctx.state.playheads?.get(pid) || {};
}

/** 进剪辑台的地址，带上版本和帧，剪辑台会换算到现在的时间线。 */
export function editHref(pid, { v, t } = {}, fps = 30) {
  const q = new URLSearchParams({ project: pid });
  if (v) {
    q.set("version", v);
    q.set("frame", String(Math.floor((Number(t) || 0) * fps + 1e-3)));
  }
  return `/assets/editor/index.html?${q}`;
}

export function drawShell(ctx) {
  const { state } = ctx;
  const host = document.getElementById("work-shell");
  const pid = state.activeProjectId;
  const p = WORK_ROUTES.has(state.route) && state.projectsCache.find((x) => x.projectId === pid);
  host.hidden = !p;
  if (!p) return;
  host.dataset.project = pid;
  const work = ctx.work?.pid === pid ? ctx.work : null;
  const from = BACK[state.workFrom] ? state.workFrom : "videos";
  const list = work?.versions() || [];
  const cur = work?.version();
  const last = list.at(-1)?.version;
  const name = (e) => `${ver(e.version)}${e.version === last ? "（最新）" : ""}${editNote(e)}`;
  const picker = list.length > 1
    ? `<select class="select" id="wz-ver" aria-label="版本">${list.map((e) => `<option value="${esc(e.version)}"${e.version === cur ? " selected" : ""}>${esc(name(e))}</option>`).join("")}</select>`
    : list.length ? `<span class="stage-ver">${esc(name(list[0]))}</span>` : "";
  host.querySelector(".stage-title").innerHTML = `
    <button type="button" data-step="back">← ${BACK[from]}</button>
    <h1 title="${esc(p.title || pid)}">${esc(p.title || pid)}</h1>
    ${picker}
    ${list.length > 1 && cur !== last ? '<button type="button" class="stage-old" id="wz-jump-latest">这是旧版 · 回到最新</button>' : ""}
    ${p.workState.latest.kind === "sample" && (!cur || cur === last) ? '<span class="stage-src">这是小样，不是全片</span>' : ""}
    <span class="stage-state" role="status">${esc(p.workState.label)}</span>
    <details class="more-menu"><summary aria-label="更多操作">⋯</summary><div class="more-pop">
      <button type="button" data-step="look">风格与动效</button>
      <button type="button" data-step="pro">专业工具</button>
      <button type="button" data-step="reuse">沿用风格做新视频</button>
      <button type="button" data-step="copy">复制作品编号</button>
    </div></details>`;
  const active = activeMode(state);
  const enc = encodeURIComponent(pid);
  const href = { brief: `#brief/${enc}`, storyboard: `#storyboard/${enc}?step=storyboard`, watch: `#watch/${enc}`,
    edit: editHref(pid), delivery: `#watch/${enc}?step=delivery` };
  host.querySelector(".stage-row").innerHTML = Object.entries(MODES).map(([k, label]) =>
    `<a href="${href[k]}" data-step="${k}"${active === k ? ' aria-current="page"' : ""}>${label}</a>`).join("");
  host.querySelector("#wz-ver")?.addEventListener("change", (e) => work.setVersion(e.target.value));
  host.querySelector("#wz-jump-latest")?.addEventListener("click", () => work.setVersion(last));
  host.onclick = (e) => {
    const step = e.target.closest("[data-step]")?.dataset.step;
    if (!step || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    host.querySelector(".more-menu").open = false;
    go(ctx, p, step, from);
  };
}

async function go(ctx, p, step, from) {
  const { state } = ctx;
  const pid = p.projectId;
  const at = playhead(ctx);
  if (step === "look") return openProjectLook(ctx, pid);
  if (step === "back") return ctx.navigate(from);
  if (step === "reuse") return reuseProject(ctx, p);
  if (step === "copy") {
    try {
      await navigator.clipboard.writeText(pid);
      return ctx.toast("已复制作品编号");
    } catch { return ctx.toast(`作品编号 ${pid}`); }
  }
  if (step === "edit") {
    window.location.href = editHref(pid, at, ctx.work?.fps() || p.delivery?.fps || 30);
    return;
  }
  if (step === "storyboard") {
    if (Number.isFinite(at.t)) state.storyboardIntent = { pid, sec: at.t };
    return ctx.navigate("storyboard", pid, true, { step });
  }
  if (step === "pro") return ctx.navigate("watch", pid, true, { ...at, step });
  if (step === "delivery") return ctx.navigate("watch", pid, true, { v: at.v, step });
  ctx.navigate(step, pid, true, step === "watch" ? at : {});
}
