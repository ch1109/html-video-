/** 收录一条灵感：放文件、圈重点、写一句话。标题、分类、用途都可以不填。 */
import { esc } from "./look-api.js";
import { focusEditor } from "./research-focus.js";
import { carry, catchFiles, day, lab, KIND } from "./research.js";

const TYPE = (f) => (f.type.startsWith("image/") ? "image" : f.type.startsWith("video/") ? "video" : f.type.startsWith("audio/") ? "audio" : /\.html?$/i.test(f.name) ? "web" : /\.(mov|mkv|m4v)$/i.test(f.name) ? "video" : "code");
const size = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const SAME = [["link", "不用了，打开原来那条"], ["version", "作为它的新一版"], ["separate", "另存一条"]];

export async function captureView(v) {
  const { body, env, ctx } = v, info = await lab.list("review").catch(() => null);
  if (!body.isConnected) return;
  let rows = [], at = 0, ed = null, leaving = false, busy = false;
  const keys = new Map(), errs = new Map(), choice = {};
  const limits = info ? Object.entries(info.limits).filter(([k]) => ["图片", "视频"].includes(k)).map(([k, n]) => `${k}最大 ${n} MB`).join("，") : "";
  body.innerHTML = `<section class="rs-new"><header class="lk-top"><button type="button" class="lk-back" data-a="back">← 返回</button><h1>收录灵感</h1></header>
    <div class="rs-two"><div class="rs-left"><div class="rs-stage"></div><ul class="rs-files" aria-label="已选的文件"></ul></div>
    <form class="rs-form lk-form"><label>喜欢哪里？照平时说话写就行<textarea class="textarea" name="intent" rows="4" maxlength="4000" placeholder="例如：只要书页先后展开的那一下"></textarea></label>
      <label>不要什么（可不填，用顿号隔开）<input class="input" name="exclude" maxlength="400" placeholder="例如：黑底、它的字体"></label>
      <label>链接（可不填）<input class="input" name="link" inputmode="url" placeholder="https://"></label>
      <fieldset class="rs-same" hidden><legend>这几个文件是</legend><label><input type="radio" name="group" value="" checked> 不同的作品，各存一条</label><label><input type="radio" name="group" value="1"> 同一个作品，合成一条</label></fieldset>
      <details><summary>更多</summary><label>标题<input class="input" name="title" maxlength="60" placeholder="不填就用文件名"></label><label>粘贴代码<textarea class="textarea mono" name="code" rows="4"></textarea></label><p class="lk-fine">代码只保存成文字，不会运行。</p>
        <fieldset><legend>以后想拿它来</legend>${Object.entries(info?.targets || {}).map(([k, n]) => `<label class="rs-inline"><input type="checkbox" name="targets" value="${k}"${["general", "code", "video"].includes(k) ? " checked" : ""}> ${esc(n)}</label>`).join("")}</fieldset></details>
      <div class="rs-dups" aria-live="polite"></div><p class="lk-msg" role="alert"></p>
      <div class="rs-go"><button class="btn btn-primary btn-lg">收录</button></div>
      <p class="lk-fine">收好后可以关掉页面。素材只存在这台电脑，等你在 Claude Code 或 Codex 里说「处理灵感待办」时，才会进入那边的模型。</p></form></div>
    <input type="file" class="sr-only" id="rs-file" multiple tabindex="-1" aria-hidden="true" accept="${esc((info?.accept || []).join(","))}"></section>`;
  const $ = (s) => body.querySelector(s), form = $(".rs-form"), msg = form.querySelector(".lk-msg"), picker = $("#rs-file");
  const uploading = () => rows.some((r) => r.state === "up" || r.state === "wait");

  function stage() {
    ed?.destroy(); ed = null;
    const r = rows[at], host = $(".rs-stage");
    if (!r) { host.innerHTML = `<div class="rs-drop"><p>把截图、录屏拖到这里</p><button type="button" class="btn" data-a="pick">选择文件</button><p class="lk-fine">也可以按 ⌘V 粘贴。${esc(limits)}</p></div>`; return; }
    ed = focusEditor(host, r.view, { focus: r.focus, onChange: (f) => { r.focus = f; } });
  }
  function files() {
    $(".rs-files").innerHTML = rows.map((r, n) => `<li${n === at ? " data-on" : ""}><button type="button" data-file="${n}" aria-pressed="${n === at}"><b>${esc(r.file.name)}</b><small>${KIND[r.view.kind]}，${size(r.file.size)}${r.state === "up" ? `，正在上传 ${Math.round(r.p * 100)}%` : r.state === "wait" ? "，等待上传" : r.state === "done" ? "，已传好" : ""}</small></button>${r.state === "bad" ? `<span class="lk-msg">${esc(r.error)}</span><button type="button" class="lk-link" data-again="${n}">重试</button>` : ""}<button type="button" class="rs-x" data-rm="${n}" aria-label="移除 ${esc(r.file.name)}">×</button></li>`).join("") + (rows.length ? `<li><button type="button" class="lk-link" data-a="pick">再加一个</button></li>` : "");
    $(".rs-same").hidden = rows.length < 2;
    dups();
  }
  /** 内容一样的才提示，由用户决定怎么处理。 */
  function dups() {
    const list = [...rows.filter((r) => r.up?.duplicates.length).map((r) => [r.key, r.file.name, r.up.duplicates[0]]), ...(form.dup || [])];
    $(".rs-dups").innerHTML = list.map(([k, name, d]) => `<fieldset class="rs-dup"><legend>${esc(name)}已经收过：「${esc(d.title)}」，${day(d.at)}</legend>${SAME.map(([x, n]) => `<label><input type="radio" name="dup-${k}" data-dup="${k}" value="${x}"${choice[k]?.how === x ? " checked" : ""} data-sid="${d.sourceId}"> ${n}</label>`).join("")}</fieldset>`).join("");
  }
  async function pump() {
    while (rows.filter((r) => r.state === "up").length < 2) {
      const r = rows.find((x) => x.state === "wait"); if (!r) return;
      r.state = "up"; r.p = 0; files();
      r.job = lab.upload(r.file, (p) => { r.p = p; const s = body.querySelector(`[data-file="${rows.indexOf(r)}"] small`); if (s) s.textContent = `${KIND[r.view.kind]}，${size(r.file.size)}，正在上传 ${Math.round(p * 100)}%`; });
      r.job.done.then((d) => { r.state = "done"; r.up = d; Object.assign(r.view, Object.fromEntries(["durationMs", "fps", "hasAudio", "lines", "kind"].filter((k) => d[k] !== undefined).map((k) => [k, d[k]]))); if (rows[at] === r) stage(); }, (e) => { r.state = "bad"; r.error = e.message; }).finally(() => { if (body.isConnected && rows.includes(r)) files(); pump(); });
    }
  }
  function add(list) {
    const room = (info?.maxBatch || 20) - rows.length;
    if (list.length > room) ctx.toast(`一次最多 ${info?.maxBatch || 20} 个，多的没有加进来`, true);
    list.slice(0, room).forEach((file) => {
      const kind = TYPE(file), r = { key: `k${Math.random().toString(36).slice(2, 8)}`, file, view: { id: "", kind, name: file.name, url: URL.createObjectURL(file) }, focus: [], state: "wait" };
      const max = (info?.limits || {})[KIND[kind]];
      if (max && file.size > max * 1048576) { r.state = "bad"; r.error = `超过 ${max} MB，请剪短或压缩后重选`; }
      rows.push(r);
    });
    if (rows.length && !ed) { at = 0; stage(); }
    files(); pump();
  }
  const drop = (n) => { const [r] = rows.splice(n, 1); r.job?.abort(); URL.revokeObjectURL(r.view.url); at = Math.min(at, Math.max(0, rows.length - 1)); stage(); files(); };

  /** 按界面上的选择拆成几条收录。 */
  function records() {
    const g = new FormData(form), base = { intent: g.get("intent").trim(), exclude: g.get("exclude"), targets: g.getAll("targets") }, link = g.get("link").trim(), code = g.get("code");
    const extra = [...(link ? [{ url: link }] : []), ...(code.trim() ? [{ code }] : [])], ok = rows.filter((r) => r.state === "done");
    const pack = (rs, more) => ({ rs, more, b: { ...base, title: "", inputs: [...rs.map((r) => ({ uploadId: r.up.uploadId })), ...more], focus: rs.flatMap((r, n) => (r.focus.length ? r.focus : [{ kind: "whole" }]).map(({ id, ...f }) => ({ ...f, inputId: `i${n + 1}` }))).concat(more.map((_, n) => ({ kind: "whole", inputId: `i${rs.length + n + 1}` }))) } });
    const out = ok.length > 1 && !g.get("group") ? [...ok.map((r) => pack([r], [])), ...(extra.length ? [pack([], extra)] : [])] : [pack(ok, extra)];
    if (out.length === 1) out[0].b.title = g.get("title").trim();
    return out;
  }
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    msg.textContent = "";
    if (uploading()) { msg.textContent = "还在上传，传好就能收录"; return; }
    if (new FormData(form).get("group") && rows.some((r) => r.state === "bad")) { msg.textContent = "有文件没传成。重试或移除它，再合成一条"; return; }
    if (rows.some((r) => r.focus.some((f) => f.kind === "component" && !f.locator))) { msg.textContent = "写一下说的是页面上的哪一块"; return; }
    const list = records().filter((r) => r.b.inputs.length || r.b.intent);
    if (!list.length) { msg.textContent = rows.length ? "没有传成功的文件，先重试或移除" : "先放一个文件、一个链接，或写一句话"; return; }
    const got = [];
    busy = true; form.querySelector(".rs-go button").disabled = true; form.dup = [];
    for (const r of list) {
      const k = r.rs[0]?.key || "extra", c = choice[k] || r.rs.map((x) => choice[x.key]).find(Boolean), b = { ...r.b, ...(c ? { duplicate: c.how, sourceId: c.sid } : {}) }, sig = JSON.stringify(b);
      if (!keys.has(sig)) keys.set(sig, crypto.randomUUID()); // 网络断了再点一次，内容没变就还是同一次
      try { got.push(await lab.act("capture", { ...b, requestKey: keys.get(sig) })); r.rs.forEach((x) => { rows.splice(rows.indexOf(x), 1); URL.revokeObjectURL(x.view.url); }); if (r.more.length) { form.link.value = ""; form.code.value = ""; } } catch (x) {
        if (x.code === "DUPLICATE") { if (!r.rs.some((y) => y.up.duplicates.length)) form.dup.push([k, "", x.details[0]]); msg.textContent = "有内容以前收过，选一下怎么处理"; } else msg.textContent = x.message;
      }
    }
    busy = false; form.querySelector(".rs-go button").disabled = false;
    if (got.length === list.length && !rows.length) { leaving = true; ctx.toast(got[0].linked ? "打开了原来那条" : got.length > 1 ? `已收录 ${got.length} 条` : "已收录"); return env.go(got.length === 1 ? { r: got[0].sourceId } : { d: "lab" }); }
    if (got.length) ctx.toast(`已收录 ${got.length} 条，剩下的处理好再点收录`);
    at = 0; stage(); files();
  };
  form.onchange = (e) => { const k = e.target.dataset.dup; if (k) choice[k] = { how: e.target.value, sid: e.target.dataset.sid }; };
  picker.onchange = () => { add([...picker.files]); picker.value = ""; };
  let warned = false;
  body.onclick = (e) => {
    const b = e.target.closest("button"), s = b?.dataset || {};
    if (s.a === "pick") picker.click();
    if (s.a === "back") { if (uploading() && !warned) { warned = true; b.textContent = "还没传完，再点一次离开"; return; } leaving = true; env.go({}); }
    if (s.file) { at = Number(s.file); stage(); files(); }
    if (s.again) { rows[s.again].state = "wait"; files(); pump(); }
    if (s.rm) drop(Number(s.rm));
  };
  const guard = (e) => { if (!leaving && uploading()) e.preventDefault(); };
  window.addEventListener("beforeunload", guard);
  v.cleanups.push(catchFiles(body, add), () => { window.removeEventListener("beforeunload", guard); ed?.destroy(); rows.forEach((r) => { r.job?.abort(); URL.revokeObjectURL(r.view.url); }); });
  stage(); files();
  add(carry.files.splice(0));
  if (carry.fill) { const { link, title, intent } = carry.fill; carry.fill = null; form.link.value = link; form.title.value = title; form.intent.value = intent; }
}
