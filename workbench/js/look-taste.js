/** 我的审美：用户自己说过的喜欢和不要。只用来排先后，能看原因、改范围、关掉、清掉。 */
import { looks, esc } from "./look-api.js";
import { coverOf, hoverPlay } from "./look-media.js";

const ask = (b) => looks.act("taste", b);
const day = (t) => { const d = new Date(t); return `${d.getMonth() + 1} 月 ${d.getDate()} 日`; };
const like = (s) => (s > 0 ? "喜欢" : "不要");

/** 范围下拉。值写成 scope:target，三档都在一个框里。 */
const scopes = (d, now = "global:") => {
  const o = (v, n) => `<option value="${esc(v)}"${v === now ? " selected" : ""}>${esc(n)}</option>`;
  return `${o("global:", "所有作品")}<optgroup label="只在这类内容">${d.scenes.map((x) => o(`scene:${x}`, x)).join("")}</optgroup>${d.projects.length ? `<optgroup label="只在这部作品">${d.projects.map((x) => o(`project:${x.id}`, x.title)).join("")}</optgroup>` : ""}`;
};
const range = (v) => { const [scope, ...t] = v.split(":"); return { scope, target: t.join(":") }; };

export async function drawTaste(host, v) {
  const { ctx, env } = v;
  let d;
  host.innerHTML = `<div class="loading-state">正在打开…</div>`;
  try { d = await ask({ do: "page" }); } catch (e) { host.innerHTML = `<div class="lk-none"><p>没能打开：${esc(e.message)}</p><button type="button" class="btn" data-a="retry">重试</button></div>`; return () => {}; }
  if (!host.isConnected) return () => {};
  let quiet = () => {};
  const n = (x) => x || 0, r = d.records;

  function draw(focus) {
    quiet();
    const card = (x) => { const i = v.names[x.id], c = i && coverOf(v.data, i); return c?.poster ? `<li class="lk-card"><button type="button" class="lk-card-main" data-open="${x.id}"><span class="lk-pic"${c.type === "video" ? ` data-src="${c.src}"` : ""}><img src="${c.poster}" alt="" loading="lazy" decoding="async"></span><b>${esc(x.name)}</b><small>${esc(i.line)}</small></button></li>` : ""; };
    host.innerHTML = `<div class="ta">
      <label class="ta-switch"><input type="checkbox" role="switch" name="on"${d.on ? " checked" : ""}> <b>按我的喜好排先后</b></label>
      <p class="lk-fine">${d.on ? "喜欢的往前排，不要的往后放，不会藏起来。你当次说的要求、搜索的字和作品里定好的要求，始终比它优先。" : "现在是基础排序。记下的喜好、收藏和研究档案都还在。"}</p>
      <h2>记下的喜好</h2>
      ${d.items.length ? `<ul class="ta-list">${d.items.map((x) => `<li><p><b data-s="${x.sign}">${like(x.sign)}</b>${esc(x.name)}</p><select class="select" data-move="${x.id}" aria-label="${esc(x.name)}用在哪里">${x.gone ? `<option selected disabled value="">作品已经不在了</option>` : ""}${scopes(d, x.gone ? "" : `${x.scope}:${x.target}`)}</select><button type="button" class="lk-link" data-drop="${x.id}" aria-label="去掉${like(x.sign)}${esc(x.name)}">去掉</button>
        <small>${esc(x.why ? `${x.by === "user" ? x.why : `你说过：“${x.why}”`}，` : "")}${day(x.updatedAt)}${x.over.map((y) => `<br>${esc(y)}`).join("")}</small></li>`).join("")}</ul>` : `<p>还没有。可以在下面直接写一条，也可以去<button type="button" class="lk-link" data-a="see">看图选择</button>，把选中的感觉记下来。</p>`}
      ${d.often.length ? `<ul class="ta-ask">${d.often.map((x, k) => `<li><p>你用过的 ${x.of} 件里有 ${x.n} 件是“${esc(x.name)}”，要记成喜好吗？</p><button type="button" class="btn btn-sm" data-yes="${k}">记下</button><button type="button" class="btn btn-sm btn-ghost" data-no="${k}">不用</button></li>`).join("")}</ul>` : ""}
      <form class="ta-add"><label>哪种感觉<select class="select" name="what" required><option value="">选一种</option>${d.dims.map((x) => `<optgroup label="${esc(x.name)}">${x.values.map((y) => `<option value="${x.key}:${esc(y.id)}">${esc(y.name)}</option>`).join("")}</optgroup>`).join("")}</select></label>
        <fieldset><legend class="sr-only">喜欢还是不要</legend><label><input type="radio" name="sign" value="1" checked> 喜欢</label><label><input type="radio" name="sign" value="-1"> 不要</label></fieldset>
        <label>用在哪里<select class="select" name="where">${scopes(d)}</select></label><button class="btn">记下</button><p class="lk-msg" role="alert"></p></form>
      ${d.explore.length ? `<h2>没怎么看过的方向</h2><p class="lk-fine">和你记下的、看过的都不太一样。${d.items.some((x) => x.sign < 0) ? "你说过不要的没有放进来。" : ""}</p><ul class="lk-cards-grid">${d.explore.map(card).join("")}</ul>` : ""}
      <p class="lk-fine ta-end">另外还有这些记录，只是记录，不影响排序：收藏 ${n(r.favorites)}，看过 ${n(r.seen)}，复制过 ${n(r.copied)}，用过 ${n(r.recent)}，你确认做成过 ${n(r.worked)}。${esc(d.basis)}。</p>
      ${d.items.length ? `<button type="button" class="lk-link" data-a="clear">清空全部喜好</button>` : ""}</div>`;
    quiet = hoverPlay(host);
    if (focus) host.querySelector(focus)?.focus({ preventScroll: true });
  }
  /** 改完马上重排，回到列表时已经是新的顺序。 */
  async function save(b, said, focus) {
    try { d = await ask(b); v.data.taste = await ask({ do: "rank", projectId: env.pid || "", contents: v.memory.content }); if (host.isConnected) draw(focus); if (said) ctx.toast(said); return true; } catch (e) { ctx.toast(e.message, true); return false; }
  }
  draw();
  host.onchange = (e) => {
    const t = e.target;
    if (t.name === "on") return save({ do: "switch", on: t.checked }, t.checked ? "按你的喜好排" : "已恢复基础排序", "[name=on]");
    if (t.dataset.move) save({ do: "move", id: t.dataset.move, ...range(t.value) }, "范围改好了", `[data-move="${t.dataset.move}"]`);
  };
  host.onsubmit = async (e) => {
    const f = e.target.closest(".ta-add");
    if (!f) return;
    e.preventDefault();
    if (!f.what.value) { f.querySelector(".lk-msg").textContent = "先选一种感觉"; return f.what.focus(); }
    const [key, ...x] = f.what.value.split(":");
    save({ do: "add", items: [{ key, value: x.join(":"), sign: Number(f.sign.value), ...range(f.where.value), why: "你自己写的" }] }, "记下了", ".ta-add select");
  };
  host.onclick = (e) => {
    const b = e.target.closest("button"), s = b?.dataset || {};
    if (s.drop) { e.stopPropagation(); return save({ do: "drop", id: s.drop }, "去掉了", ".ta-add select"); }
    if (s.yes) { e.stopPropagation(); const x = d.often[s.yes]; return save({ do: "add", items: [{ key: x.key, value: x.value, sign: 1, scope: "global", why: `用过的 ${x.of} 件里有 ${x.n} 件是这样，你同意记下` }] }, "记下了", ".ta-add select"); }
    if (s.no) { e.stopPropagation(); const x = d.often[s.no]; return save({ do: "skip", key: x.key, value: x.value }, "以后不问这一条", ".ta-add select"); }
    if (s.a === "clear") {
      e.stopPropagation();
      ctx.openModal("清空全部喜好？", `<p>会去掉记下的 ${d.items.length} 条，不能恢复。收藏、研究档案、原作和配方都不动。</p><div class="form-foot"><button type="button" class="btn" data-no>取消</button><button type="button" class="btn btn-crimson" data-yes>清空</button></div>`);
      document.querySelector("#modal-backdrop [data-no]").onclick = () => ctx.closeModal();
      document.querySelector("#modal-backdrop [data-yes]").onclick = async () => { if (await save({ do: "clear", confirm: true }, "已清空", ".ta-add select")) ctx.closeModal(); };
    }
  };
  return () => { quiet(); host.onchange = host.onsubmit = host.onclick = null; };
}

/** 从看图选择记下来。默认全勾上，用户可以只留几条。rows: [{key, value, sign, name}] */
export async function rememberDialog(ctx, rows, pid = "") {
  let d;
  try { d = await ask({ do: "page" }); } catch (e) { return ctx.toast(e.message, true); }
  const here = d.projects.some((x) => x.id === pid) ? `project:${pid}` : "global:";
  ctx.openModal("以后也先给我看这样的", `<form class="form-stack lk-form" id="ta-keep"><fieldset class="ta-picks"><legend>记下哪几条</legend>${rows.map((r, n) => `<label><input type="checkbox" name="row" value="${n}" checked> ${like(r.sign)} ${esc(r.name)}</label>`).join("")}</fieldset>
    <label>用在哪里<select class="select" name="where">${scopes(d, here)}</select></label><p class="lk-fine">只影响排先后。随时能在「我的资产」的「我的审美」里改掉或关掉。</p><p class="lk-msg" role="alert"></p><div class="form-foot"><button class="btn btn-primary">记下</button></div></form>`);
  const f = document.getElementById("ta-keep");
  f.onsubmit = async (e) => {
    e.preventDefault();
    const items = [...f.querySelectorAll("[name=row]:checked")].map((x) => ({ ...rows[x.value], ...range(f.where.value), why: "看图选择时记的" }));
    if (!items.length) { f.querySelector(".lk-msg").textContent = "至少留一条"; return; }
    try { await ask({ do: "add", items }); ctx.closeModal(); ctx.toast(`记下了 ${items.length} 条`); } catch (x) { f.querySelector(".lk-msg").textContent = x.message; }
  };
}
