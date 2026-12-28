/** 我的研究室：接口、列表、待办提示、离线包。收录在 research-capture.js，核对与取用在 research-detail.js。 */
import { esc } from "./look-api.js";
import { copy } from "./look-apply.js";
import { addRules, hasRule } from "./look-mix.js";
import { sec } from "./research-focus.js";

async function call(url, body) {
  const r = await fetch(url, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || `请求失败（${r.status}）`), { code: d.code, details: d.details, status: r.status });
  return d;
}
export const lab = {
  list: (view = "all", q = "") => call(`/api/research?${new URLSearchParams({ view, q })}`),
  get: (id) => call(`/api/research/${id}`),
  act: (action, body = {}) => call(`/api/research/${action}`, body),
  /** 传一个文件，边传边报进度。返回 {done, abort} */
  upload(file, progress) {
    const x = new XMLHttpRequest();
    const done = new Promise((ok, no) => {
      x.open("PUT", "/api/research/upload"); x.setRequestHeader("X-File-Name", encodeURIComponent(file.name));
      x.upload.onprogress = (e) => e.lengthComputable && progress(e.loaded / e.total);
      x.onload = () => { let d = {}; try { d = JSON.parse(x.responseText); } catch { /* 下面按失败处理 */ } x.status === 200 ? ok(d) : no(new Error(d.error || `没有传成（${x.status}）`)); };
      x.onerror = () => no(new Error("网络断了，没有传完")); x.onabort = () => no(new Error("已取消"));
      x.send(file);
    });
    return { done, abort: () => x.abort() };
  },
};
export const SAY = "处理灵感待办";
export const day = (t) => { const d = new Date(t); return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
export const KIND = { image: "图片", video: "视频", audio: "声音", web: "网页代码", code: "代码", link: "链接", text: "文字" };
/** 从列表页拖进来、粘贴进来的文件，带到收录页。 */
export const carry = { files: [] };

export const asRule = (r, ids) => ({ ref: `${r.id}@${r.usable}`, rules: ids || r.rules.map((x) => x.id), name: r.title, exclude: r.exclude });

/** 状态说成一句人话：现在怎样、下一步是谁。 */
export function saying(r) {
  const t = r.task;
  if (!t) return r.next;
  if (t.status === "running") return t.mode === "offline" ? `任务包已导出，${day(t.expiresAt)} 前导回` : `${t.by} 正在分析`;
  if (t.status === "queued" && t.notBefore && new Date(t.notBefore) > new Date()) return "刚才没成，稍后会自动重排";
  if (t.status === "needs_input") return `要补材料：${t.need.missing.join("、")}`;
  if (t.status === "failed") return `没分析成：${t.error?.reason || ""}`;
  return r.next;
}

export async function drawLab(host, v, { view = "all", q = "", bare = false } = {}) {
  const { env, ctx } = v;
  let d;
  try { d = await lab.list(view, q); } catch (e) { host.innerHTML = `<div class="lk-none"><p>研究室没能打开：${esc(e.message)}</p><button type="button" class="btn" data-a="retry">重试</button></div>`; return; }
  if (!host.isConnected) return;
  const row = (r) => `<li class="rs-row${r.revoked ? " is-off" : ""}"><button type="button" class="rs-open" data-r="${r.id}">
      <span class="rs-pic">${r.cover ? `<img src="${r.cover}" alt="" loading="lazy" decoding="async">` : `<span>${r.kinds.map((k) => KIND[k]).join("、")}</span>`}${r.durationMs ? `<small>${sec(r.durationMs)} 秒</small>` : ""}</span>
      <span class="rs-main"><b>${esc(r.title)}</b>${r.intent ? `<q>${esc(r.intent)}</q>` : ""}${view === "usable" || !r.task && r.rules.length ? `<span class="rs-rules">${r.rules.slice(0, 2).map((x) => esc(x.keep)).join(" ")}</span>` : ""}</span>
      <span class="rs-state" data-st="${r.task?.status || (r.usable ? "usable" : "none")}"><em>${esc(saying(r))}</em>${r.task && r.usable ? "<small>旧版可用</small>" : ""}<small>${day(r.createdAt)}${r.pinned ? "，已置顶" : ""}</small></span></button>
      ${r.usable && !r.revoked && !r.archived ? `<button type="button" class="btn btn-sm" data-borrow="${r.id}" aria-pressed="${hasRule(r.id)}">${hasRule(r.id) ? "已在组合里" : "借用"}</button>` : `<span></span>`}</li>`;
  const empty = { all: "看到喜欢的，先放进来。以后做片子时，可以只借它的那一点。", todo: "没有在等的。", review: "没有等你核对的。", usable: q ? "没有找到。可以用自己的话搜，比如当时写的那句。" : "还没有核对过的规则。核对一条收录、勾选想留的，就会出现在这里。", archived: "没有归档的内容。" }[q && view !== "usable" ? "usable" : view];
  host.innerHTML = `${bare ? "" : `<div class="lk-tabs rs-tabs" role="group" aria-label="研究室分类">${Object.entries(d.views).map(([k, n]) => `<button type="button" data-view="${k}" aria-pressed="${k === view}">${n} <small>${d.counts[k]}</small></button>`).join("")}</div>
      ${d.waiting ? `<div class="rs-call"><p><b>${d.waiting} 条等着分析。</b>在 Claude Code 或 Codex 里说「${SAY}」就会开始。素材到那时才会进入那边的模型。</p><div><button type="button" class="btn btn-sm" data-lab="say">复制这句话</button><button type="button" class="btn btn-ghost btn-sm" data-lab="pack">导出任务包</button><button type="button" class="btn btn-ghost btn-sm" data-lab="import">导入结果</button></div></div>` : ""}`}
    ${d.items.length ? `<ul class="rs-list">${d.items.map(row).join("")}</ul>` : `<div class="rs-empty${view === "all" && !q ? " is-drop" : ""}">${view === "all" && !q ? `<span class="rs-empty-kicker">个人审美研究工作流</span>` : ""}<p>${esc(empty)}</p>${view === "all" && !q ? `<ol class="rs-empty-steps"><li><span class="tnum">01</span><b>拖入或粘贴原片</b><small>支持截图、录屏、短片或网页源码</small></li><li><span class="tnum">02</span><b>圈选片段与亮点</b><small>精准框定帧内细节或起止秒数</small></li><li><span class="tnum">03</span><b>提炼可复用规则</b><small>核对确认后直接跨题试做并写进作品</small></li></ol><button type="button" class="btn btn-primary" data-a="add">收录第一条</button><p class="lk-fine">可以把截图、录屏直接拖到这里，或按 ⌘V 粘贴。</p>` : ""}</div>`}
    ${!bare && !d.waiting && d.items.length ? `<p class="lk-fine rs-foot"><button type="button" class="lk-link" data-lab="import">导入离线任务包的结果</button></p>` : ""}
    ${bare ? "" : `<details class="rs-links"><summary>接上了哪些工具</summary><div aria-live="polite"></div></details>`}`;
  const links = host.querySelector(".rs-links");
  if (links) links.ontoggle = () => { if (links.open && !links.dataset.on) { links.dataset.on = 1; drawLinks(links.querySelector("div")); } };
  host.onclick = async (e) => {
    const b = e.target.closest("button"), s = b?.dataset || {};
    if (s.borrow) { const r = d.items.find((x) => x.id === s.borrow); addRules([asRule(r)]); b.setAttribute("aria-pressed", true); b.textContent = "已在组合里"; ctx.toast(`已借用「${r.title}」，在底部的组合里`); }
    if (s.view) { e.stopPropagation(); v.memory.s = s.view === "all" ? "" : s.view; env.sync?.({ d: "lab", s: v.memory.s, q: v.memory.q }); await drawLab(host, v, { view: s.view, q }); host.querySelector(`[data-view="${s.view}"]`)?.focus(); }
    if (s.lab === "say") copy(ctx, SAY, "已复制，去对话里粘贴发送");
    if (s.lab === "pack") packDialog(v, d.items.length && view === "all" ? d.items : (await lab.list("todo")).items, () => drawLab(host, v, { view, q, bare }));
    if (s.lab === "import") importDialog(v, () => drawLab(host, v, { view, q, bare }));
  };
}

/** 接上的能当场检查，没接上的写明现在怎么办。 */
async function drawLinks(box) {
  let d;
  try { d = await lab.act("links", {}); } catch (e) { box.textContent = `没能打开：${e.message}`; return; }
  box.innerHTML = `<ul>${d.links.map((x) => `<li><p><b>${esc(x.name)}</b><em data-on="${x.on}">${x.on ? "能用" : "没有接入"}</em></p><small>${esc(x.now)}${x.last ? `上次来领是 ${day(x.last)}。` : ""}</small>${x.id === "agent" ? `<p class="rs-check"><button type="button" class="btn btn-sm">检查一下</button> <span role="status"></span></p>` : ""}</li>`).join("")}</ul>`;
  const b = box.querySelector(".rs-check button"), say = box.querySelector(".rs-check span");
  b.onclick = async (e) => {
    e.stopPropagation(); b.disabled = true; say.textContent = "正在连一次…"; say.dataset.ok = "";
    try { const r = await lab.act("links", { check: true }); say.textContent = r.say; say.dataset.ok = r.ok; } catch (x) { say.textContent = x.message; say.dataset.ok = false; }
    b.disabled = false; b.focus();
  };
}

/** 拖进来或粘贴，直接去收录页。 */
export function catchFiles(el, take) {
  const files = (dt) => [...(dt?.files || [])];
  const over = (e) => { if ([...(e.dataTransfer?.types || [])].includes("Files")) { e.preventDefault(); el.toggleAttribute("data-over", e.type !== "dragleave"); } };
  const drop = (e) => { const f = files(e.dataTransfer); if (!f.length) return; e.preventDefault(); el.removeAttribute("data-over"); take(f); };
  const paste = (e) => { const f = files(e.clipboardData); if (f.length) { e.preventDefault(); take(f); } };
  const page = el.closest(".lk-dialog-body") || document, on = [[el, "dragover", over], [el, "dragleave", over], [el, "drop", drop], [page, "paste", paste]];
  on.forEach(([n, t, f]) => n.addEventListener(t, f));
  return () => on.forEach(([n, t, f]) => n.removeEventListener(t, f));
}

// ---------------------------------------------------------------- 离线任务包

async function packDialog({ ctx }, items, done) {
  const rows = items.filter((r) => r.task?.status === "queued").slice(0, 5), full = await Promise.all(rows.map((r) => lab.get(r.id)));
  ctx.openModal("导出离线任务包", rows.length ? `<form class="form-stack lk-form" id="rs-pack"><p>一次最多 5 条，24 小时内导回有效。原件默认不放进去，勾选了才带上。</p>
    ${full.map((d) => `<fieldset class="rs-packrow"><legend>${esc(d.title)}</legend>${d.inputs.filter((x) => x.url && x.kind !== "link").map((x) => `<label><input type="checkbox" name="${d.id}" value="${x.id}"> 带上原件：${esc(x.name)}</label>`).join("") || "<small>没有文件，只有文字或链接</small>"}</fieldset>`).join("")}
    <p class="lk-fine">不带原件的，对方看不到画面，多半只能回复“缺材料”。</p><p class="lk-msg" role="alert"></p><div class="form-foot"><button class="btn btn-primary">导出</button></div></form>` : `<p>没有等着分析的收录。</p>`);
  const f = document.getElementById("rs-pack");
  if (f) f.onsubmit = async (e) => {
    e.preventDefault();
    try {
      const allow = {}; f.querySelectorAll("input:checked").forEach((x) => (allow[x.name] ||= []).push(x.value));
      const p = await lab.act("pack", { ids: rows.map((r) => r.id), allow });
      const a = Object.assign(document.createElement("a"), { href: `/research/packs/${p.id}.zip`, download: `${p.id}.zip` }); document.body.append(a); a.click(); a.remove();
      ctx.closeModal(); ctx.toast(`已导出 ${Object.keys(p.tasks).length} 条，${day(p.expiresAt)} 前导回`); done();
    } catch (x) { f.querySelector(".lk-msg").textContent = x.message; }
  };
}
export function importDialog({ ctx }, done) {
  ctx.openModal("导入结果", `<form class="form-stack lk-form" id="rs-imp"><label>选择对方交回的压缩包，或 result.json<input type="file" name="f" accept=".zip,.json" required></label><div class="rs-implist" aria-live="polite"></div><p class="lk-msg" role="alert"></p><div class="form-foot"><button class="btn btn-primary">导入</button></div></form>`);
  const f = document.getElementById("rs-imp");
  f.onsubmit = async (e) => {
    e.preventDefault();
    const file = f.f.files[0], msg = f.querySelector(".lk-msg");
    if (file.size > 14 * 1048576) { msg.textContent = "文件太大。只需要带 results/result.json，不用带原件。"; return; }
    try {
      const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] || ""); r.onerror = no; r.readAsDataURL(file); });
      const { results } = await lab.act("import", { data });
      msg.textContent = "";
      f.querySelector(".rs-implist").innerHTML = `<ul>${results.map((r) => `<li><b>${r.ok ? (r.repeated ? "已经导入过" : r.status === "needs_input" ? "对方说缺材料" : "已收到，等你核对") : "没有导入"}</b> ${esc(r.ok ? "" : r.error)}</li>`).join("")}</ul>`;
      done();
    } catch (x) { msg.textContent = x.message; }
  };
}
