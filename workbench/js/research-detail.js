/** 一条收录：左边原作，右边我的话和分析。核对、改要求、取用都在这里。 */
import { esc } from "./look-api.js";
import { copy, openApply } from "./look-apply.js";
import { catalog } from "./look-catalog.js";
import { addRules } from "./look-mix.js";
import { focusEditor, label, sec } from "./research-focus.js";
import { webPreview } from "./look-web.js";
import { trialLine } from "./look-trials.js";
import { asRule, day, lab, saying, SAY, KIND } from "./research.js";

const lines = (a) => a.map((x) => `<li>${esc(x)}</li>`).join("");

export async function labView(v, id) {
  const { body, env, ctx } = v;
  let d, ed = null, web = null, at = 0, target = "general", picked = null, subject = "", timer = 0, dirty = false, seq = 0;
  const dead = () => !body.isConnected;
  async function load() { d = await lab.get(id); }
  try { await load(); } catch (e) { body.innerHTML = `<div class="lk-none"><p>${esc(e.message)}。</p><button type="button" class="btn" data-a="back">回到研究室</button></div>`; body.onclick = (x) => x.target.dataset.a && env.go({ d: "lab" }); return; }
  if (dead()) return;
  const mark = () => JSON.stringify([d.task?.id, d.task?.status, d.usable, d.revision, d.candidate?.n, d.inputs.map((x) => x.converting)]);

  function media() {
    ed?.destroy(); web?.destroy(); ed = web = null;
    const x = d.inputs[at], host = body.querySelector(".rs-stage");
    if (d.revoked) { host.innerHTML = `<p class="lk-none">已停止使用这份素材。原件还在这台电脑上，恢复后可以再看。</p>`; return; }
    ed = focusEditor(host, x, { focus: d.focus.filter((f) => f.inputId === x.id) });
    if (!x.run) return;
    // 同一条里有录屏或截图，跑不起来时就拿它们代替
    const film = d.inputs.find((i) => i.kind === "video" && (i.play || i.url) && !i.converting), shot = d.inputs.find((i) => i.kind === "image" && i.url), box = document.createElement("div");
    host.prepend(box);
    web = webPreview(box, { run: x.run.url, gpu: x.run.gpu, outside: x.run.outside, video: film && (film.play || film.url), image: shot?.url || film?.poster, source: true, name: x.name });
  }
  const show = (e) => { const f = d.focus.find((x) => x.id === e.focusId); if (!f) return; const n = d.inputs.findIndex((x) => x.id === f.inputId); if (n !== at) { at = n; tabs(); media(); } ed?.show(f, e.atMs ?? null); };
  const tabs = () => { const t = body.querySelector(".rs-inputs"); if (t) t.innerHTML = d.inputs.length > 1 ? d.inputs.map((x, n) => `<button type="button" data-in="${n}" aria-pressed="${n === at}">${n + 1}. ${esc(x.kind === "text" ? "文字" : x.name)}</button>`).join("") : ""; };

  // ---- 右栏各段
  const mine = () => `<section class="rs-mine"><div class="rs-head2"><h2>我的原话</h2><button type="button" class="lk-link" data-a="edit"${d.archived || d.revoked ? " hidden" : ""}>改要求或补素材</button></div>
      <p class="rs-say">${d.intent ? esc(d.intent) : "没有写"}</p>${d.exclude.length ? `<p class="rs-no">不要：${d.exclude.map(esc).join("、")}</p>` : ""}<div class="rs-editbox" hidden></div></section>`;
  function status() {
    const t = d.task;
    if (d.archived) return `<section class="rs-now"><p>已归档。</p><button type="button" class="btn btn-sm" data-mark="restore">恢复</button></section>`;
    if (d.revoked) return `<section class="rs-now"><p>已停止使用，搜不到也不会再被读取。用过它的旧作品仍保留当时的文字。</p><button type="button" class="btn btn-sm" data-mark="allow">恢复使用</button></section>`;
    if (!t) return d.candidate || d.usable ? "" : `<section class="rs-now"><p>${d.note ? "只存了笔记。" : "还没有分析。"}</p><button type="button" class="btn btn-sm" data-a="rerun">排队分析</button></section>`;
    if (t.status === "queued") return `<section class="rs-now"><p><b>${esc(saying(d))}。</b>在 Claude Code 或 Codex 里说「${SAY}」就会开始，可以先关掉页面。</p><div><button type="button" class="btn btn-sm" data-a="say">复制这句话</button><button type="button" class="btn btn-ghost btn-sm" data-task="cancel">不分析了</button></div></section>`;
    if (t.status === "running") return `<section class="rs-now"><p><b>${esc(saying(d))}。</b>${t.mode === "offline" ? "结果导回来之前，这里不会有变化。" : `最近一次回音 ${day(t.beatAt)}。`}</p><button type="button" class="btn btn-ghost btn-sm" data-task="cancel">取消</button></section>`;
    if (t.status === "needs_input") return `<section class="rs-now is-warn"><p><b>${esc(saying(d))}。</b>${esc(t.need.nextAction)}</p>${t.need.summary ? `<p class="lk-fine">${esc(t.need.summary)}</p>` : ""}<div><button type="button" class="btn btn-sm btn-primary" data-a="edit">补素材</button><button type="button" class="btn btn-ghost btn-sm" data-task="cancel">不分析了</button></div></section>`;
    if (t.status === "failed") return `<section class="rs-now is-warn"><p><b>没分析成。</b>${esc(t.error?.reason || "")}</p><div><button type="button" class="btn btn-sm btn-primary" data-task="retry">重试</button><button type="button" class="btn btn-ghost btn-sm" data-task="cancel">不分析了</button></div></section>`;
    return "";
  }
  const ruleRow = (r, ev) => `<li class="rs-rule"><label><input type="checkbox" name="pick" value="${r.id}"><span><i>${esc(r.say)}</i>${esc(r.keep)}</span></label>
      <div class="rs-basis">${r.basis.map((b) => { const n = ev.findIndex((e) => e.id === b); return `<button type="button" class="lk-link" data-ev="${n}">依据 ${n + 1}</button>`; }).join("")}<details><summary>改写</summary><label>保留什么<textarea class="textarea" rows="2" data-w="keep" data-id="${r.id}">${esc(r.keep)}</textarea></label><label>怎样算没做到<textarea class="textarea" rows="2" data-w="failure" data-id="${r.id}">${esc(r.failure)}</textarea></label><label>可以换掉（顿号隔开）<input class="input" data-w="replace" data-id="${r.id}" value="${esc(r.replace.join("、"))}"></label></details></div></li>`;
  function review() {
    const c = d.candidate;
    if (!c || d.task?.status !== "review") return "";
    const r = c.result;
    return `<form class="rs-review lk-form"><h2>等你核对</h2><p class="rs-sum">${esc(r.summary)}</p>
      <h3>看到的</h3><ol class="rs-ev">${r.evidence.map((e, n) => { const f = d.focus.find((x) => x.id === e.focusId); return `<li><button type="button" data-ev="${n}"><span>${esc(e.observation)}</span><small>${e.atMs != null ? `${sec(e.atMs)} 秒` : f ? esc(label(f)) : ""}，点开看原作</small></button></li>`; }).join("")}</ol>
      ${r.hypotheses.length ? `<h3>猜的，不能当结论</h3><ul class="rs-guess">${lines(r.hypotheses)}</ul>` : ""}
      <h3>可以借走的</h3><p class="lk-fine">只勾真正想要的。没勾的不会进任何指令。</p>
      ${r.rules.length ? `<ul class="rs-ruleset">${r.rules.map((x) => ruleRow(x, r.evidence)).join("")}</ul>` : `<p class="lk-none">这次没有得出能借用的规则。</p>`}
      <p class="lk-fine rs-map"></p>${r.limitations.length ? `<p class="lk-fine">没弄清的：${r.limitations.map(esc).join("；")}</p>` : ""}
      <label>给它起个名字<input class="input" name="name" maxlength="60" value="${esc(d.title)}"></label><label>个人备注（可不填）<textarea class="textarea" name="note" rows="2" maxlength="2000">${esc(d.note)}</textarea></label>
      <p class="lk-msg" role="alert"></p><div class="rs-acts"><button class="btn btn-primary">保存为可复用</button><button type="button" class="btn" data-a="note">只存备注</button><button type="button" class="btn btn-ghost" data-a="back2" aria-expanded="false">退回重做</button><button type="button" class="btn btn-ghost" data-a="drop">放弃</button></div>
      <div class="rs-backbox" hidden><label>哪里不对？下一轮会照着改<input class="input" name="why" maxlength="600"></label><button type="button" class="btn btn-sm" data-a="sendback">退回</button></div></form>`;
  }
  function useIt() {
    const c = d.cards[0];
    if (!c || !d.usable || d.archived) return "";
    picked ||= c.rules.map((r) => r.id);
    return `<section class="rs-use"><div class="rs-head2"><h2>${d.task?.status === "review" ? "现在能用的（旧版）" : "可以直接用"}</h2><small>第 ${c.version} 版</small></div>
      <ul class="rs-ruleset">${c.rules.map((r) => `<li class="rs-rule"><label><input type="checkbox" name="use" value="${r.id}"${picked.includes(r.id) ? " checked" : ""}><span><i>${esc(r.say)}</i>${esc(r.keep)}</span></label></li>`).join("")}</ul>
      <div class="rs-acts"><button type="button" class="btn btn-primary" data-a="apply">应用到作品</button><button type="button" class="btn" data-a="mix">加入组合</button></div>
      <h3>复制给别的工具</h3><div class="lk-tabs" role="group" aria-label="用途">${Object.entries({ general: "通用", code: "网页或代码", video: "视频", image: "生图", edit: "剪辑或 AE", terms: "检索词" }).map(([k, n]) => `<button type="button" data-target="${k}" aria-pressed="${k === target}">${n}</button>`).join("")}</div>
      <label class="rs-subject"${target === "terms" ? " hidden" : ""}>用在什么内容上（可不填）<input class="input" name="subject" maxlength="2000" value="${esc(subject)}" placeholder="例如：书房岛首页"></label>
      <div class="rs-out" aria-live="polite"></div>
      <h3>照着做过吗</h3><div class="tr-line" aria-live="polite"></div></section>`;
  }
  const more = () => `<details class="rs-more"><summary>更多</summary>
      ${d.cards[0]?.test ? `<p><b>换题检验</b> ${esc(d.cards[0].test)}</p>` : ""}${d.cards.length > 1 ? `<p><b>历史版本</b> ${d.cards.map((c) => `第 ${c.version} 版（${day(c.at)}，${c.rules.length} 条）`).join("、")}</p>` : ""}
      ${d.usedBy.projects.length || d.usedBy.recipes.length ? `<p><b>用在</b> ${[...d.usedBy.projects, ...d.usedBy.recipes.map((x) => `配方「${x}」`)].map(esc).join("、")}</p>` : ""}
      <details><summary>经过</summary><ul class="rs-log">${d.history.slice().reverse().map((h) => `<li><small>${day(h.at)}</small> ${esc(h.note)}${h.by && !["user", "system"].includes(h.by) ? `（${esc(h.by)}）` : ""}</li>`).join("")}</ul></details>
      <div class="rs-acts"><button type="button" class="btn btn-ghost btn-sm" data-mark="${d.pinned ? "unpin" : "pin"}">${d.pinned ? "取消置顶" : "置顶"}</button>${d.task || d.archived || d.revoked ? "" : `<button type="button" class="btn btn-ghost btn-sm" data-a="rerun">重新分析</button>`}${d.archived ? "" : `<button type="button" class="btn btn-ghost btn-sm" data-mark="archive">归档</button>`}${d.revoked ? "" : `<button type="button" class="btn btn-ghost btn-sm" data-mark="revoke">停止使用这份素材</button>`}<button type="button" class="btn btn-ghost btn-sm" data-a="remove">删除</button></div></details>`;
  const late = () => d.late.map((x) => `<section class="rs-now is-warn"><p><b>有一份来晚了的分析。</b>${esc(x.summary)}</p><p class="lk-fine">${x.changed.length ? `它对应的是旧要求，之后你改过：${x.changed.map(esc).join("、")}。` : "你的要求没有变过。"}</p><button type="button" class="btn btn-sm" data-late="${x.id}">还是用它，拿来核对</button></section>`).join("");

  function draw() {
    dirty = false;
    body.innerHTML = `<article class="rs-page"><div class="lk-crumb"><button type="button" class="lk-back" data-a="back">← 我的研究室</button><span class="rs-crumb-right"><span class="mono">${d.id}</span>${v.darkroomBtn ? v.darkroomBtn() : ""}</span></div>
      <header class="rs-title"><h1>${esc(d.title)}</h1><p>${d.kinds.map((k) => KIND[k]).join("、")}，${day(d.createdAt)}收录${d.names.length ? `，也叫${d.names.map((n) => `「${esc(n)}」`).join("、")}` : ""}</p></header>
      <div class="rs-two"><div class="rs-left"><div class="lk-tabs rs-inputs"></div><div class="rs-stage"></div></div><div class="rs-right">${late()}${mine()}${status()}${review()}${useIt()}${more()}</div></div></article>`;
    tabs(); media(); mapping();
    if (d.usable && !d.archived && d.cards[0]) { output(); tried(); }
  }
  const tried = () => { const el = body.querySelector(".tr-line"); if (el && picked.length) trialLine(el, v, `${id}@${d.cards[0].version}`, picked); };
  /** 归到哪个做法：把编号换成名字。没有归属也不影响使用。 */
  async function mapping() {
    const el = body.querySelector(".rs-map"), m = d.candidate?.result.mapping;
    if (!el || !m) return;
    if (m.kind === "gap") { el.textContent = `目录里还没有对应的做法：${m.reason}`; return; }
    const c = await catalog().catch(() => null);
    if (el.isConnected && c) el.innerHTML = `${{ direct: "就是", combination: "由这几种合成：", variant: "接近" }[m.kind]}${m.ids.map((i) => `<button type="button" class="lk-link" data-entry="${i}">${esc(c.byId[i]?.name || i)}</button>`).join("、")}。${esc(m.reason)}`;
  }
  /** 换用途、换规则会重新生成。你改过还没存的，先问要不要留。 */
  async function output(sure = false) {
    const box = body.querySelector(".rs-out"), area = box?.querySelector("textarea");
    if (!box) return;
    if (!sure && area && !area.hidden && area.value.trim() !== box.querySelector("pre").textContent) {
      if (box.querySelector(".rs-ask")) return;
      const was = box.dataset.for, p = document.createElement("div"), text = () => area.value;
      p.className = "rs-ask"; p.setAttribute("role", "alert"); p.innerHTML = `<b>你改过的还没存。</b><button type="button" class="btn btn-sm">另存成我的一版</button><button type="button" class="btn btn-ghost btn-sm">不要了</button>`;
      const [yes, no] = p.querySelectorAll("button"), used = JSON.parse(box.dataset.rules);
      yes.onclick = async (e) => { e.stopPropagation(); try { await lab.act("keep", { id, target: was, rules: used, text: text() }); ctx.toast("已另存"); output(true); } catch (x) { ctx.toast(x.message, true); } };
      no.onclick = (e) => { e.stopPropagation(); output(true); };
      box.prepend(p); yes.focus(); return;
    }
    const n = ++seq;
    if (!picked.length) { box.innerHTML = `<p class="lk-fine">上面至少勾一条。</p>`; return; }
    try {
      const o = await lab.act("output", { id, target, rules: picked, subject });
      if (n !== seq || !box.isConnected) return;
      box.dataset.for = target; box.dataset.rules = JSON.stringify(picked);
      box.innerHTML = `${target === "terms" && o.names.length ? `<ul class="rs-terms">${o.names.map((x) => `<li><b>${esc(x.zh)}</b> ${esc(x.en)} <small>${esc(x.basis)}</small></li>`).join("")}</ul>` : ""}${o.text ? `<pre tabindex="0">${esc(o.text)}</pre><textarea class="textarea" aria-label="改这段说明" hidden></textarea>` : ""}${o.left?.length ? `<p class="lk-fine">${o.left.map((x) => esc(x.why)).join("；")}，没有写进去。</p>` : ""}
        <div class="rs-acts">${o.text ? `<button type="button" class="btn" data-copy>复制</button>` : ""}${o.drafts?.length ? `<button type="button" class="btn btn-ghost" data-draft>复制 AI 写的那版</button>` : ""}${o.text ? `<button type="button" class="btn btn-ghost" data-edit>自己改</button><button type="button" class="btn btn-ghost" data-keep hidden>另存成我的一版</button>` : ""}</div>${o.mine?.length ? `<ul class="rs-ownwords">${o.mine.map((x) => `<li><span>我改的，${day(x.at)}${x.version !== d.cards[0].version ? `，按第 ${x.version} 版规则` : ""}</span><details><summary>看内容</summary><pre tabindex="0">${esc(x.text)}</pre></details><button type="button" class="btn btn-sm" data-own="${x.id}">复制</button><button type="button" class="btn btn-ghost btn-sm" data-forget="${x.id}">删除</button></li>`).join("")}</ul>` : ""}${o.note ? `<p class="lk-fine">${esc(o.note)}</p>` : ""}`;
      const area = box.querySelector("textarea");
      box.onclick = async (e) => {
        const s = e.target.closest("button")?.dataset || {}, changed = area && !area.hidden && area.value.trim() !== o.text;
        if ("edit" in s) { const on = area.hidden; area.hidden = !on; box.querySelector("pre").hidden = on; box.querySelector("[data-keep]").hidden = !on; e.target.textContent = on ? "不改了" : "自己改"; if (on) { area.value = o.text; area.style.height = `${Math.min(520, area.scrollHeight + 4)}px`; area.focus(); } }
        if ("keep" in s) { if (!changed) return ctx.toast("还没有改动"); try { await lab.act("keep", { id, target, rules: picked, text: area.value }); ctx.toast("已另存，系统生成的那份没动"); area.hidden = true; output(); } catch (x) { ctx.toast(x.message, true); } }
        if (s.own) copy(ctx, o.mine.find((x) => x.id === s.own).text, "已复制你改的那版");
        if (s.forget) { if (!e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = "确定删除"; return; } await lab.act("forget", { id, item: s.forget }).catch((x) => ctx.toast(x.message, true)); output(); }
        if (e.target.closest("[data-copy]")) copy(ctx, changed ? area.value : o.text, "已复制"); if (e.target.closest("[data-draft]")) copy(ctx, o.drafts[0].text, "已复制 AI 写的那版，里面的 {主体} 要换成你的内容");
      };
    } catch (x) { if (n === seq && box.isConnected) box.innerHTML = `<p class="lk-fine">${esc(x.message)}</p>`; }
  }
  async function again(note) { await load(); if (dead()) return; draw(); if (note) ctx.toast(note); }
  const guard = async (fn) => { try { await fn(); } catch (x) { const m = body.querySelector(".rs-review .lk-msg"); m ? (m.textContent = x.message) : ctx.toast(x.message, true); if (x.code === "STALE_REVISION") again(); } };

  /** 改原话、改选区、补素材：都会变成新的一版，重新排队。 */
  function editBox() {
    const box = body.querySelector(".rs-editbox"), x = d.inputs[at];
    if (!box.hidden) { box.hidden = true; box.replaceChildren(); return media(); }
    let focus = d.focus, files = [];
    box.hidden = false;
    box.innerHTML = `<form class="lk-form"><label>喜欢哪里<textarea class="textarea" name="intent" rows="3" maxlength="4000">${esc(d.intent)}</textarea></label><label>不要什么<input class="input" name="exclude" value="${esc(d.exclude.join("、"))}"></label><label>补素材<input type="file" multiple name="add"></label><ul class="rs-files"></ul>
      <p class="lk-fine">左边可以直接改选区。保存后会重新排队分析，现在能用的版本不受影响。</p><p class="lk-msg" role="alert"></p><div class="rs-acts"><button class="btn btn-primary btn-sm">保存并重新分析</button><button type="button" class="btn btn-ghost btn-sm" data-a="edit">取消</button></div></form>`;
    const f = box.firstElementChild, msg = f.querySelector(".lk-msg");
    dirty = true;
    if (!d.revoked) { ed?.destroy(); ed = focusEditor(body.querySelector(".rs-stage"), x, { focus: d.focus.filter((y) => y.inputId === x.id), onChange: (n) => { focus = [...d.focus.filter((y) => y.inputId !== x.id), ...(n.length ? n : [{ kind: "whole", inputId: x.id }])]; } }); }
    f.add.onchange = () => { files = [...f.add.files]; };
    f.onsubmit = async (e) => {
      e.preventDefault(); msg.textContent = ""; f.querySelector(".btn-primary").disabled = true;
      try {
        const add = [];
        for (const file of files) { const li = Object.assign(document.createElement("li"), { textContent: file.name }); f.querySelector(".rs-files").append(li); add.push({ uploadId: (await lab.upload(file, (p) => { li.textContent = `${file.name}，${Math.round(p * 100)}%`; }).done).uploadId }); }
        const all = [...focus, ...add.map((_, n) => ({ kind: "whole", inputId: `i${d.inputs.length + n + 1}` }))];
        await lab.act("amend", { id, baseRevision: d.revision, intent: f.intent.value, exclude: f.exclude.value, focus: all, ...(add.length ? { add } : {}) });
        await again("已保存");
      } catch (x2) { msg.textContent = x2.message; f.querySelector(".btn-primary").disabled = false; }
    };
    f.intent.focus();
  }
  function picks(f) {
    return [...f.querySelectorAll("[name=pick]:checked")].map((x) => { const old = d.candidate.result.rules.find((r) => r.id === x.value), p = { id: x.value }; f.querySelectorAll(`[data-w][data-id="${x.value}"]`).forEach((w) => { const was = Array.isArray(old[w.dataset.w]) ? old[w.dataset.w].join("、") : old[w.dataset.w]; if (w.value.trim() !== was) p[w.dataset.w] = w.value.trim(); }); return p; });
  }
  const save = (f, only) => guard(async () => {
    const p = only ? [] : picks(f);
    if (!only && !p.length) { f.querySelector(".lk-msg").textContent = "先勾选想留下的规则。都不想要，就写一句备注，点「只存备注」"; return; }
    await lab.act("save", { taskId: d.task.id, candidate: d.candidate.n, picks: p, name: f.name.value, note: f.note.value });
    picked = null; await again(only ? "备注已保存" : "已保存，以后可以直接借用");
  });
  body.onsubmit = (e) => { if (e.target.classList.contains("rs-review")) { e.preventDefault(); save(e.target); } };
  body.oninput = (e) => { if (e.target.closest(".rs-review")) dirty = true; if (e.target.name === "subject") { subject = e.target.value; clearTimeout(body.wait); body.wait = setTimeout(output, 250); } };
  body.onchange = (e) => { if (e.target.name === "use") { picked = [...body.querySelectorAll("[name=use]:checked")].map((x) => x.value); output(); tried(); } };
  const mix = () => { if (!picked.length) { ctx.toast("上面至少勾一条"); return false; } addRules([asRule({ ...d, rules: d.cards[0].rules }, picked)]); return true; };
  body.onclick = (e) => {
    const b = e.target.closest("button"), s = b?.dataset || {};
    if (!b) return;
    if (s.in) { at = Number(s.in); tabs(); media(); }
    if (s.ev) show(d.candidate.result.evidence[s.ev]);
    if (s.entry) env.go({ entry: s.entry });
    if (s.target) { target = s.target; body.querySelectorAll("[data-target]").forEach((x) => x.setAttribute("aria-pressed", x === b)); body.querySelector(".rs-subject").hidden = target === "terms"; output(); }
    if (s.task) guard(async () => { await lab.act(s.task, { taskId: d.task.id }); await again(); });
    if (s.late) guard(async () => { await lab.act("rebind", { lateId: s.late }); await again("拿来了，请核对"); });
    if (s.mark) guard(async () => { await lab.act(s.mark, { id }); await again({ archive: "已归档", revoke: "已停止使用", restore: "已恢复，没有重新排队", allow: "已恢复使用" }[s.mark]); });
    const f = b.closest(".rs-review");
    if (s.a === "back") env.go({ d: "lab" });
    if (s.a === "edit") editBox();
    if (s.a === "say") copy(ctx, SAY, "已复制，去对话里粘贴发送");
    if (s.a === "rerun") guard(async () => { await lab.act("rerun", { id }); await again("已排队"); });
    if (s.a === "note") f.note.value.trim() ? save(f, true) : (f.querySelector(".lk-msg").textContent = "先写一句备注");
    if (s.a === "back2") { const x = f.querySelector(".rs-backbox"); x.hidden = !x.hidden; b.setAttribute("aria-expanded", !x.hidden); if (!x.hidden) x.querySelector("input").focus(); }
    if (s.a === "sendback") guard(async () => { await lab.act("back", { taskId: d.task.id, candidate: d.candidate.n, note: f.why.value }); await again("已退回，重新排队"); });
    if (s.a === "drop") guard(async () => { await lab.act("drop", { taskId: d.task.id, candidate: d.candidate.n }); await again("已放弃这份分析，收录还在"); });
    if (s.a === "mix" && mix()) ctx.toast("已加入组合，在底部");
    if (s.a === "apply" && mix()) openApply(v).catch((x) => ctx.toast(x.message, true));
    if (s.a === "remove") guard(async () => {
      const r = await lab.act("remove", { id }), used = [...r.impact.projects, ...r.impact.recipes.map((x) => `配方「${x}」`)];
      ctx.openModal("删除这条收录？", `<p>删除后搜不到，也不能再借用。${used.length ? `有 ${used.length} 处用过它：${used.map(esc).join("、")}。这些地方会保留当时的文字，并标明来源已失效。` : "没有作品或配方用到它。"}</p><div class="form-foot"><button type="button" class="btn" data-no>取消</button><button type="button" class="btn btn-crimson" data-yes>删除</button></div>`);
      document.querySelector("[data-no]").onclick = () => ctx.closeModal();
      document.querySelector("[data-yes]").onclick = () => guard(async () => { await lab.act("remove", { id, confirm: true }); ctx.closeModal(); ctx.toast("已删除"); env.go({ d: "lab" }); });
    });
  };
  // 等着的时候自己更新；正在填写就先不打扰
  const watch = async () => { timer = setTimeout(watch, 5000); if (dirty || document.hidden || !(["queued", "running"].includes(d.task?.status) || d.inputs.some((x) => x.converting))) return; const was = mark(); try { await load(); } catch { return; } if (!dead() && !dirty && was !== mark()) draw(); };
  timer = setTimeout(watch, 5000);
  v.cleanups.push(() => { clearTimeout(timer); ed?.destroy(); web?.destroy(); });
  draw();
}
