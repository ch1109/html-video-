/** 试做与核对：原作、试做、换题并排看，逐条说做到没有。结论由系统按你勾的算，不能自己填。 */
import { esc } from "./look-api.js";
import { catalog } from "./look-catalog.js";
import { coverOf } from "./look-media.js";
import { day, lab } from "./research.js";
import { sec } from "./research-focus.js";

const TARGET = { image: "图片", video: "视频", code: "网页或代码", edit: "剪辑或 AE" };
const when = (r) => `${r.tool.name}${r.tool.version ? ` ${r.tool.version}` : ""}`;

/** 规则这一页和试做这一页之间只传编号。 */
export const trialRoute = (ref, rules) => ({ try: ref, ...(rules?.length ? { rules: rules.join(",") } : {}) });

/** 条目页、收录页上的一行：试到哪一步了。 */
export async function trialLine(host, v, ref, rules) {
  let d;
  try { d = await lab.act("trials", { ref, rules }); } catch { host.replaceChildren(); return; }
  if (!host.isConnected) return;
  const rows = d.groups.map((g) => `${TARGET[g.target]}（${esc(when({ tool: { name: g.tool, version: g.version } }))}）<b>${esc(g.say)}</b>`);
  host.innerHTML = `<p>${rows.length ? `${rows.join("；")}。` : d.old.length ? "规则改过字，还没有重新试做。" : "还没有照着做过，不知道换了内容灵不灵。"} <button type="button" class="lk-link">${rows.length || d.old.length ? "看试做记录" : "交一份做出来的"}</button></p>`;
  host.querySelector("button").onclick = (e) => { e.stopPropagation(); v.env.go(trialRoute(ref, rules)); };
}

async function origin(v, base) {
  if (base.startsWith("RS-")) {
    const d = await lab.get(base).catch(() => null), x = d?.inputs.find((i) => ["image", "video"].includes(i.kind) && i.url), f = d?.focus.find((y) => y.inputId === x?.id && y.kind === "time");
    return x && { kind: x.kind, url: x.play || x.url, poster: x.poster, at: (f?.startMs || 0) / 1000, name: d.title };
  }
  const e = (await catalog()).byId[base], l = e?.links.find((y) => y.role === "demo" && v.names[y.id]), p = l && coverOf(v.data, v.names[l.id]);
  return p?.poster ? { kind: p.type === "video" ? "video" : "image", url: p.src || p.poster, poster: p.poster, at: 0, name: v.names[l.id].name } : null;
}

const pic = (f, label, at = 0) => (!f ? `<div class="tr-pic tr-none">没有可看的原作</div>` : f.kind === "video" ? `<div class="tr-pic"><video src="${esc(f.url)}" poster="${esc(f.poster || "")}" preload="metadata" muted playsinline controls data-at="${at}" aria-label="${esc(label)}"></video></div>`
  : f.kind === "image" ? `<div class="tr-pic"><img src="${esc(f.url)}" alt="${esc(label)}"></div>` : `<div class="tr-pic tr-none"><a href="${esc(f.url)}" target="_blank" rel="noopener">打开${esc(f.name)}</a></div>`);

export async function trialView(v, ref, rules) {
  const { body, env, ctx } = v;
  let d, src, openForm = null, judging = null;
  const load = async () => { d = await lab.act("trials", { ref, rules }); };
  try { await load(); src = await origin(v, d.subject.base).catch(() => null); } catch (e) { body.innerHTML = `<div class="lk-none"><p>${esc(e.message)}。</p><button type="button" class="btn">返回</button></div>`; body.onclick = (x) => x.target.closest("button") && env.go({}); return; }
  if (!body.isConnected) return;

  const judged = (r) => {
    const show = (x, who) => `<div class="tr-done" data-v="${x.verdict}"><p><b>${{ ok: "全部做到", partial: "部分做到", fail: "没有成立" }[x.verdict]}</b><small>${who}，${day(x.at)}</small></p>
      <ul>${r.checks.map((c) => `<li data-r="${x.results[c.id]}"><i>${esc(d.results[x.results[c.id]])}</i>${esc(c.text)}</li>`).join("")}</ul>${x.fails.length ? `<p>问题：${x.fails.map((f) => `${esc(f.kind)}${f.where ? `（${esc(f.where)}）` : ""}`).join("、")}</p>` : ""}${x.note ? `<p>${esc(x.note)}</p>` : ""}</div>`;
    return `${r.review ? show(r.review, "你看过") : ""}${!r.review && r.aiReview ? show(r.aiReview, "AI 核对，未经人看") : ""}${r.past?.length ? `<p class="lk-fine">改过 ${r.past.length} 次结论。</p>` : ""}`;
  };
  const checkForm = (r) => `<form class="tr-judge lk-form" data-judge="${r.id}">${r.checks.map((c) => `<fieldset><legend>${c.kind === "hard" ? "这次必须守住：" : ""}${esc(c.text)}</legend>${Object.entries(d.results).map(([k, n]) => `<label><input type="radio" name="${c.id}" value="${k}"${r.review?.results[c.id] === k ? " checked" : ""}> ${n}</label>`).join("")}</fieldset>`).join("")}
      <fieldset><legend>哪里不对（没成立时至少选一个）</legend>${d.fails.map((f) => `<label><input type="checkbox" name="fail" value="${f}"> ${f}</label>`).join("")}</fieldset>
      <label>在哪里（可不填）<span class="tr-where"><input class="input" name="where" maxlength="80" placeholder="例如：左上角，或 1.2 秒">${r.files[0].kind === "video" ? `<button type="button" class="btn btn-ghost btn-sm" data-now>填现在这一刻</button>` : ""}</span></label>
      <label>备注（可不填）<textarea class="textarea" name="note" rows="2" maxlength="1000"></textarea></label><p class="lk-msg" role="alert"></p><div class="rs-acts"><button class="btn btn-primary btn-sm">记下结论</button><button type="button" class="btn btn-ghost btn-sm" data-stop>先不核对</button></div></form>`;
  const one = (r, first) => `<section class="tr-one" data-id="${r.id}">${r.files.map((f) => pic(f, `${d.kinds[r.kind]}：${r.inputs.topic}`)).join("")}
      <h3>${esc(d.kinds[r.kind])}：${esc(r.inputs.topic)}</h3><p class="lk-fine">${r.attempt > 1 ? `第 ${r.attempt} 次，` : ""}${r.shared ? "随库提供" : r.by === "agent" ? "Agent 交回" : "你交的"}，${day(r.at)}${r.source ? `，来自${esc(r.source)}` : ""}${[r.inputs.aspect, r.inputs.seconds ? `${r.inputs.seconds} 秒` : ""].filter(Boolean).map((x) => `，${x}`).join("")}</p>
      ${judging === r.id ? checkForm(r) : `${judged(r)}<div class="rs-acts"><button type="button" class="btn btn-sm${r.review ? " btn-ghost" : ""}" data-check="${r.id}">${r.review ? "重新核对" : "逐条核对"}</button>${r.review && r.review.verdict !== "ok" && first ? `<button type="button" class="btn btn-ghost btn-sm" data-redo="${r.id}">交重做的</button>` : ""}</div>`}
      ${r.tool.params || r.tool.seed || r.prompt || r.note ? `<details><summary>当时怎么做的</summary><p class="lk-fine">${[r.tool.params && `参数：${esc(r.tool.params)}`, r.tool.seed ? `种子：${esc(r.tool.seed)}` : "种子没有记录，再做一次结果会不同", r.note && esc(r.note)].filter(Boolean).join("；")}。</p>${r.prompt ? `<pre tabindex="0">${esc(r.prompt)}</pre>` : ""}</details>` : ""}</section>`;
  const group = (g, n) => { const redone = new Set(g.items.map((x) => x.retryOf).filter(Boolean)), clips = [src, ...g.items.flatMap((r) => r.files)].filter((x) => x?.kind === "video").length;
    return `<section class="tr-group" data-g="${n}"><header><h2>${TARGET[g.target]}，${esc(when({ tool: { name: g.tool, version: g.version } }))}</h2><p data-s="${g.state}"><b>${esc(g.say)}</b>。${esc(g.why)}${g.waiting && g.state !== "review" ? `，还有 ${g.waiting} 份没看` : ""}</p>${clips > 1 ? `<button type="button" class="btn btn-sm" data-play>一起播放</button>` : ""}</header>
      <div class="tr-row"><section class="tr-one">${pic(src, "原作", src?.at)}<h3>原作${src ? `：${esc(src.name)}` : ""}</h3>${src?.at ? `<p class="lk-fine">从选中的 ${sec(src.at * 1000)} 秒开始</p>` : ""}</section>${g.items.map((r) => one(r, !redone.has(r.id))).join("")}</div></section>`; };
  const form = () => { const prev = [...d.groups, ...d.old].flatMap((g) => g.items).find((r) => r.id === openForm?.redo), t = prev || {};
    return `<form class="tr-new lk-form"><h2>${prev ? `重做「${esc(prev.inputs.topic)}」，上一次的会留着` : "交一份做出来的"}</h2>
      <label>成品，图片、视频或代码都行<input type="file" name="files" multiple required></label>
      <div class="lk-two"><label>做的是<select class="input" name="target">${Object.entries(TARGET).map(([k, n]) => `<option value="${k}"${(t.target || "video") === k ? " selected" : ""}>${n}</option>`).join("")}</select></label><label>用了什么工具<input class="input" name="tool" maxlength="120" required value="${esc(t.tool?.name || "")}" placeholder="例如：可灵、AE、Claude Code"></label></div>
      <fieldset><legend>内容和原作比</legend>${Object.entries(d.kinds).map(([k, n]) => `<label><input type="radio" name="kind" value="${k}"${(t.kind || "swap") === k ? " checked" : ""}> ${n}</label>`).join("")}</fieldset>
      <label>这次做的是什么内容<input class="input" name="topic" maxlength="200" required value="${esc(t.inputs?.topic || "")}" placeholder="例如：山顶车站的开场"></label>
      <details><summary>更多</summary><label>工具版本或模型名<input class="input" name="version" maxlength="120" value="${esc(t.tool?.version || "")}"></label><label>参数<input class="input" name="params" maxlength="120"></label><label>种子<input class="input" name="seed" maxlength="120"></label><label>画面上的文字<input class="input" name="text" maxlength="1000"></label><label>这次还必须守住什么（用顿号隔开）<input class="input" name="hard" maxlength="400" placeholder="例如：品牌橙不能变"></label><label>从哪来的<input class="input" name="source" maxlength="200" placeholder="例如：朋友用别的软件做的"></label><label>当时用的提示词<textarea class="textarea" name="prompt" rows="4" maxlength="8000"></textarea></label></details>
      <p class="lk-msg" role="alert"></p><div class="rs-acts"><button class="btn btn-primary">交上来</button><button type="button" class="btn btn-ghost" data-a="noform">取消</button></div></form>`; };

  function draw() {
    const mixed = d.controlled.filter((x) => !x.controlled);
    body.innerHTML = `<article class="lk-page tr-page"><div class="lk-crumb"><button type="button" class="lk-back" data-a="back">← 返回</button></div>
      <header class="lk-top"><h1>${esc(d.subject.name)}，试做得怎么样</h1>${openForm ? "" : `<button type="button" class="btn btn-primary" data-a="new">交一份做出来的</button>`}</header>
      <ul class="tr-rule">${d.subject.core.map((c) => `<li>${esc(c.text)}</li>`).join("")}${d.subject.exclude.map((x) => `<li>不要${esc(x)}</li>`).join("")}</ul>
      ${openForm ? form() : ""}
      ${d.groups.map(group).join("") || (openForm ? "" : `<p class="lk-none"><b>未试做。</b>拿这条规则去做一件东西，再回来对着原作看它做到没有。在原来的题材上做到，再换个题材也做到，才算已验证。</p>`)}
      ${mixed.length ? `<p class="lk-fine">不同工具的结果${[...new Set(mixed.flatMap((x) => x.diff))].join("、")}也不一样，不能直接当成工具的差别。</p>` : ""}
      ${d.old.length ? `<details class="tr-old"${d.groups.length ? "" : " open"}><summary>规则改字之前的试做，结论不沿用到现在这一版</summary>${d.old.map((g, n) => `<p class="lk-fine">当时的规则：${esc(g.rule)}</p>${group(g, `o${n}`)}`).join("")}</details>` : ""}</article>`;
    const f = body.querySelector(".tr-new"); if (f) { f.querySelector("input").focus({ preventScroll: true }); f.scrollIntoView({ block: "nearest" }); }
  }
  const again = async (note) => { await load(); if (!body.isConnected) return; draw(); if (note) ctx.toast(note); };
  /** 从各自的关键时刻一起放。原作从你选中的那一段开始，其余从头开始。 */
  async function together(box, b) {
    const all = [...box.querySelectorAll("video")];
    if (b.dataset.on) { all.forEach((x) => x.pause()); delete b.dataset.on; b.textContent = "一起播放"; return; }
    await Promise.all(all.map((x) => new Promise((ok) => { x.muted = true; x.pause(); x.onseeked = ok; x.currentTime = Number(x.dataset.at) + 0.001; setTimeout(ok, 1500); })));
    if (!box.isConnected) return;
    b.dataset.on = 1; b.textContent = "都停下"; await Promise.all(all.map((x) => x.play().catch(() => {})));
  }
  body.onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, msg = f.querySelector(".lk-msg"), go = f.querySelector(".btn-primary"), g = new FormData(f);
    msg.textContent = ""; go.disabled = true;
    try {
      if (f.dataset.judge) {
        const r = [...d.groups, ...d.old].flatMap((x) => x.items).find((x) => x.id === f.dataset.judge), where = String(g.get("where") || "").trim();
        await lab.act("judge", { id: r.id, results: Object.fromEntries(r.checks.map((c) => [c.id, g.get(c.id)])), fails: g.getAll("fail").map((kind) => ({ kind, where })), note: g.get("note") });
        judging = null; await again("记下了");
      } else {
        const ids = [];
        for (const file of f.files.files) { const k = `${file.name}|${file.size}|${file.lastModified}`; if (!openForm.up.has(k)) openForm.up.set(k, (await lab.upload(file, (p) => { msg.textContent = `正在传${file.name}，${Math.round(p * 100)}%`; }).done).uploadId); ids.push(openForm.up.get(k)); }
        await lab.act("trial", { requestKey: openForm.key, ref: d.subject.ref, rules: d.subject.rules, target: g.get("target"), kind: g.get("kind"), topic: g.get("topic"), text: g.get("text"), tool: { name: g.get("tool"), version: g.get("version"), params: g.get("params"), seed: g.get("seed") }, hard: g.get("hard"), source: g.get("source"), prompt: g.get("prompt"), files: ids, ...(openForm.redo ? { retryOf: openForm.redo } : {}) });
        openForm = null; await again("收到了，接着逐条核对");
      }
    } catch (x) { msg.textContent = x.message; go.disabled = false; if (openForm && x.code === "KEY_CONFLICT") openForm.key = crypto.randomUUID(); }
  };
  body.onclick = (e) => {
    const b = e.target.closest("button"), s = b?.dataset || {};
    if (!b) return;
    if (s.a === "back") history.length > 1 ? history.back() : env.go({});
    if (s.a === "new") { openForm = { key: crypto.randomUUID(), up: new Map() }; draw(); }
    if (s.a === "noform") { openForm = null; draw(); }
    if (s.redo) { openForm = { key: crypto.randomUUID(), up: new Map(), redo: s.redo }; draw(); }
    if (s.check) { judging = s.check; draw(); body.querySelector(`[data-judge="${s.check}"] input`)?.focus(); }
    if ("stop" in s) { judging = null; draw(); }
    if ("now" in s) { const x = b.closest(".tr-one").querySelector("video"); b.previousElementSibling.value = `${x.currentTime.toFixed(1)} 秒`; }
    if ("play" in s) together(b.closest(".tr-group"), b);
  };
  v.cleanups.push(() => body.querySelectorAll("video").forEach((x) => x.pause()));
  draw();
}
