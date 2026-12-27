/** 应用前预览、写入作品、复制指令、另存配方；以及作品当前的选择与成片核对。 */
import { looks, esc } from "./look-api.js";
import { getMix, patchMix, mixEntry, mergeSelection, clearMix, swapRefs } from "./look-mix.js";

export const copy = async (ctx, text, ok) => { try { await navigator.clipboard.writeText(text); ctx.toast(ok); } catch { ctx.openModal("复制这段文字", `<textarea class="textarea lk-copy" rows="16" readonly>${esc(text)}</textarea>`); document.querySelector(".lk-copy").select(); } };
const selNow = () => ({ entries: [mixEntry()], locks: getMix().locks.map((dim) => ({ dim })), note: getMix().note, exclude: getMix().exclude });
const split = (s) => [...new Set(s.split(/[、,，;；\n]/).map((x) => x.trim()).filter(Boolean))];

/** 作用范围选项：整部、每一幕、每个镜头、自选时间。 */
function scopes(tl) {
  const o = [["project", "整部作品"]];
  tl.scenes.forEach((s) => { o.push([`scene:${s.id}`, `第 ${s.n} 幕 ${s.text.slice(0, 14)}`]); if (s.shots.length > 1) s.shots.forEach((h, i) => o.push([`shot:${s.id}:${h.id}`, `　第 ${s.n} 幕第 ${i + 1} 镜 ${h.text.slice(0, 12)}`])); });
  if (tl.total) o.push(["range", "自选时间段"]);
  return o;
}

/** upgrade：只把作品现有选择里的某些来源换成新版，不动别的。 */
export async function openApply(v, upgrade = null) {
  const { ctx, env } = v, ups = { ...upgrade };
  const works = env.pid ? [] : (await looks.projects()).filter((p) => !p.archived);
  let pid = env.pid || ctx.state?.activeProjectId || "", state = null, res = null, seq = 0, sent = "";
  if (!env.pid && !works.some((p) => p.projectId === pid)) pid = "";
  ctx.openModal("看看会改什么", `<div class="lk-apply">
    ${env.pid ? "" : `<label>用在哪部作品 <select class="select" id="lk-pid"><option value="">先不用在作品里</option>${works.map((p) => `<option value="${esc(p.projectId)}"${p.projectId === pid ? " selected" : ""}>${esc(p.title || p.projectId)}</option>`).join("")}</select></label>`}
    <label id="lk-scope-row" hidden>用在哪一段 <select class="select" id="lk-scope"></select></label>
    <div id="lk-range" hidden><label>从第几秒 <input class="input" type="number" min="0" step="0.1" id="lk-from"></label><label>到第几秒 <input class="input" type="number" min="0" step="0.1" id="lk-to"></label></div>
    <label>不要什么（可不填，用顿号隔开）<input class="input" id="lk-not" maxlength="400" value="${esc(getMix().exclude.join("、"))}" placeholder="例如：黑底、翻页"></label>
    <label>还想叮嘱一句（可不填）<input class="input" id="lk-note" maxlength="400" value="${esc(getMix().note)}"></label>
    <div id="lk-diff" aria-live="polite"></div><details id="lk-raw"><summary>Agent 会收到的原文</summary><pre></pre></details>
    <div class="form-foot"><button type="button" class="btn btn-ghost" data-a="recipe">存成配方</button><button type="button" class="btn" data-a="external">复制给别的工具</button><button type="button" class="btn btn-primary" data-a="go">应用</button></div></div>`);
  const wide = document.querySelector(".lk-apply");
  wide.closest(".modal-dialog").classList.add("modal-wide");
  const box = wide, $ = (s) => box.querySelector(s), go = $("[data-a=go]");
  const scope = () => {
    const [level, a, b] = $("#lk-scope").value.split(":"), fps = state.timeline.fps;
    if (level === "given") return env.scope || { level: "range", start: Math.round(env.seconds[0] * fps), end: Math.round(env.seconds[1] * fps) };
    if (level === "scene") return { level, sceneId: a };
    if (level === "shot") return { level, sceneId: a, shotId: b };
    if (level === "range") return { level, start: Math.round($("#lk-from").value * fps), end: Math.round($("#lk-to").value * fps) };
    return { level: "project" };
  };
  const selection = () => swapRefs({ ...(upgrade ? { ...state.selection, exclude: split($("#lk-not").value) } : pid && state ? mergeSelection(state.selection, scope()) : selNow()), note: $("#lk-note").value.trim() }, ups);
  async function load() {
    const loadSeq = ++seq;
    sent = "";
    state = null;
    go.disabled = true;
    go.textContent = pid ? "应用" : "复制中文指令";
    const nextState = pid ? await looks.project(pid, "state") : null;
    if (loadSeq !== seq || !box.isConnected) return;
    state = nextState;
    $("#lk-scope-row").hidden = !state || Boolean(upgrade);
    if (upgrade && state) { $("#lk-not").value = (state.selection.exclude || []).join("、"); $("#lk-note").value = state.selection.note || ""; }
    if (state) $("#lk-scope").innerHTML = (env.scope || env.seconds ? [["given", env.scopeLabel || "刚才选中的部分"]] : []).concat(scopes(state.timeline)).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join("");
    await preview();
  }
  async function preview() {
    const n = ++seq;
    sent = ""; // 内容变了就是新的一次提交
    go.disabled = true;
    $("#lk-range").hidden = !(state && $("#lk-scope").value === "range");
    go.textContent = pid ? "应用" : "复制中文指令";
    try {
      res = pid ? await looks.project(pid, "preview", { selection: selection() }) : await looks.act("preview", { selection: selection() });
      if (n !== seq || !box.isConnected) return;
      const col = (t, rows, cls) => `<div class="${cls}"><h3>${t}</h3>${rows.length ? `<ul>${rows.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "<p>无</p>"}</div>`;
      $("#lk-diff").innerHTML = `${res.conflicts.length ? `<ul class="lk-conflicts">${res.conflicts.map((c) => `<li class="${c.block ? "block" : ""}"><b>${c.block ? "必须先解决" : "提醒"}</b> ${esc(c.message)}。<span>${esc(c.fix)}。</span></li>`).join("")}</ul>` : ""}
        ${res.needs.length ? `<div class="lk-needs"><b>动手前要先有</b><ul>${res.needs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul><small>没有的话，Agent 会停下来问你，不会自己编。</small></div>` : ""}
        ${updateRows(res.updates, "改用最新")}
        <div class="lk-diff">${col("会改", res.diff.change, "c")}${res.diff.drop.length ? col("会去掉", res.diff.drop, "x") : ""}${col("加入的动效", res.diff.effects, "e")}${col("保持不变", res.diff.keep, "k")}</div>`;
      $("#lk-raw pre").textContent = res.context;
      go.disabled = res.blocked;
    } catch (e) { if (n === seq) { $("#lk-diff").innerHTML = `<p class="lk-msg" role="alert">${esc(e.message)}</p>`; go.disabled = true; } }
  }
  box.onchange = (e) => { if (e.target.id === "lk-not") patchMix({ exclude: split(e.target.value) }); if (e.target.id === "lk-pid") { pid = e.target.value; load().catch((x) => ctx.toast(x.message, true)); } else if (e.target.id !== "lk-raw") preview(); };
  box.onclick = async (e) => {
    const a = e.target.dataset.a, up = e.target.dataset.up;
    try {
      if (up) { ups[up] = e.target.dataset.to; return preview(); }
      if (a === "recipe") return recipeDialog(ctx, selection(), pid);
      if (a === "external") { const r = pid ? await looks.project(pid, "preview", { selection: selection(), external: true }) : await looks.act("preview", { selection: selection(), external: true }); return copy(ctx, r.context, "已复制，编号都已展开，可直接发给别的工具"); }
      if (a !== "go") return;
      if (!pid) return copy(ctx, res.context, "已复制中文指令");
      if (!state) return;
      go.disabled = true;
      sent ||= crypto.randomUUID(); // 断网后再点一次，服务器认得出是同一次
      const s = await looks.project(pid, "apply", { selection: selection(), baseRevision: state.revision, requestKey: sent });
      if (!upgrade) clearMix();
      ctx.closeModal();
      env.onApplied?.(s);
      if (window.parent && window.parent !== window) {
        const used = s?.resolved?.used || [];
        const label = used.find((u) => u.ref?.startsWith("S"))?.name
          || used[0]?.name
          || s?.selection?.entries?.[0]?.style
          || "";
        window.parent.postMessage({ type: "avs-look-applied", pid, label, look: s?.selection || null }, window.location.origin);
      }
      ctx.toast("已应用到作品，Agent 下次接手时会读到");
      openProjectLook(ctx, pid);
    } catch (x) { ctx.toast(x.message, true); go.disabled = false; if (x.code === "REVISION_CONFLICT") load(); }
  };
  await load();
}

/** 来源出了新版：只提示，换不换由用户点。 */
const updateRows = (rows, act) => (rows?.length ? `<ul class="lk-updates">${rows.map((u) => `<li>「${esc(u.name)}」有更新，这里用的是${esc(u.now)}，最新是${esc(u.latest)}。<button type="button" class="lk-link" data-up="${esc(u.ref)}" data-to="${esc(u.to)}">${act}</button></li>`).join("")}</ul>` : "");

function recipeDialog(ctx, selection, projectId) {
  ctx.openModal("存成配方", `<form class="form-stack lk-form" id="lk-recipe"><label>配方名<input class="input" name="name" required maxlength="40"></label><label>什么时候用（可不填）<input class="input" name="note" maxlength="300"></label><p class="lk-fine">配方只记设计上的选择，不带这部作品的镜头、时间、文案、图片和声音。${selection.exclude?.length ? `会一起存下「不要：${selection.exclude.map(esc).join("、")}」。` : ""}</p><p class="lk-msg" role="alert"></p><div class="form-foot"><button class="btn btn-primary">保存</button></div></form>`);
  const f = document.getElementById("lk-recipe");
  f.onsubmit = async (e) => { e.preventDefault(); try { await looks.act("recipe", { name: f.elements.name.value, note: f.elements.note.value, selection, ...(projectId ? { projectId } : {}) }); ctx.closeModal(); ctx.toast("配方已保存"); } catch (x) { f.querySelector(".lk-msg").textContent = x.message; } };
}

const LOCKS = { layout: "构图网格", type: "字体排版", color: "色彩", material: "材质光影", motion: "运动规律", camera: "镜头语言", rhythm: "节奏停留", transition: "转场衔接", sound: "声画关系", narrative: "叙事方式", copy: "文案", footage: "素材", audio: "音轨", duration: "时长" };
/** 从作品沉淀：由用户说清这部片值得留下什么，存成新资产；不会改动所用的原风格。 */
function keepDialog(ctx, pid, r) {
  const base = r?.used.find((u) => u.ref.startsWith("S"));
  ctx.openModal("把这部作品收成新风格", `<form class="form-stack lk-form" id="lk-keep"><label>名称<input class="input" name="name" required maxlength="40"></label><label>最值得留下的画面特征<textarea class="textarea" name="visual" rows="3" required maxlength="600"></textarea></label><label>适合什么内容<input class="input" name="use" maxlength="200"></label><p class="lk-fine">会记下它来自哪部作品${base ? `、参考了「${esc(base.name)}」` : ""}。原风格不会被改动。</p><p class="lk-msg" role="alert"></p><div class="form-foot"><button class="btn btn-primary">收录</button></div></form>`);
  const f = document.getElementById("lk-keep");
  f.onsubmit = async (e) => {
    e.preventDefault();
    const fields = { ...Object.fromEntries([...new FormData(f)].filter(([, x]) => x.trim())), origin: `作品 ${pid}${base ? `，参考 ${base.ref}` : ""}` };
    try { const a = await looks.act("add", { kind: "style", fields }); ctx.closeModal(); ctx.toast(`已收录为 ${a.id}`); } catch (x) { f.querySelector(".lk-msg").textContent = x.message; }
  };
}

const RESULT = { pass: "符合", fail: "有偏差", unknown: "无法判断" };
/** 作品现在用的是什么、Agent 读过没有、成片符合到什么程度。 */
export async function openProjectLook(ctx, pid) {
  const s = await looks.project(pid, "state"), r = s.resolved;
  const line = (e) => { const n = (ref) => r?.used.find((u) => u.ref === ref)?.name || ref; const at = { project: "整部作品", scene: "一幕", shot: "一个镜头", range: `${(e.scope.start / s.timeline.fps).toFixed(1)}–${(e.scope.end / s.timeline.fps).toFixed(1)} 秒` }[e.scope.level];
    return `<li><b>${at}</b> ${[e.style && `主风格「${esc(n(e.style))}」`, ...(e.borrow || []).map((b) => `${b.dims.map((d) => LOCKS[d]).join("、")}借自「${esc(n(b.asset))}」`), e.effect && `动效「${esc(n(e.effect))}」`, ...(e.rules || []).map((x) => `单独借用「${esc(x.name)}」${x.gone ? "（来源已失效，按存下的原文）" : ""}`), e.params && "自定参数"].filter(Boolean).join("，")}</li>`; };
  const last = s.acks.at(-1), fresh = last && r && last.sha === r.sha;
  ctx.openModal("这部作品的风格与动效", `<div class="lk-state">
    ${s.selection ? `<ul class="lk-entries">${s.selection.entries.map(line).join("")}</ul>${s.selection.locks.length ? `<p>不许改：${s.selection.locks.map((k) => esc(k.note || LOCKS[k.dim] || k.dim)).join("、")}</p>` : ""}${s.selection.exclude?.length ? `<p>不要：${s.selection.exclude.map(esc).join("、")}</p>` : ""}
      <p class="lk-read ${fresh ? "yes" : ""}">${fresh ? `Agent 已读过这一版：${esc(last.note)}` : "Agent 还没读到这一版。把下面这句话发到对话里，它会先读要求再动手。"}</p>
      ${updateRows(s.updates, "看看换了会怎样")}
      ${s.error ? `<p class="lk-msg" role="alert">${esc(s.error)}。请重新选择。</p>` : ""}` : `<p>还没有选。去「创作灵感库」挑一个，或让 Agent 按内容决定。</p>`}
    <div class="lk-state-acts">${s.selection ? `<button type="button" class="btn btn-primary" data-a="say">复制给 Agent 的话</button><button type="button" class="btn" data-a="ext">复制给别的工具</button><button type="button" class="btn" data-a="check">核对成片</button><button type="button" class="btn" data-a="keep">收成新风格</button>` : ""}
      <button type="button" class="btn" data-a="pick">${s.selection ? "换一个" : "去挑选"}</button>
      <button type="button" class="btn btn-ghost" data-a="undo" ${s.canUndo ? "" : "disabled"}>撤销</button><button type="button" class="btn btn-ghost" data-a="redo" ${s.canRedo ? "" : "disabled"}>恢复</button></div>
    <div class="lk-check" aria-live="polite"></div></div>`);
  const box = document.querySelector(".lk-state");
  box.closest(".modal-dialog").classList.add("modal-wide");
  box.onclick = async (e) => {
    const b = e.target.closest("button"), a = b?.dataset.a;
    if (b?.dataset.up) return openApply({ ctx, env: { pid } }, { [b.dataset.up]: b.dataset.to }).catch((x) => ctx.toast(x.message, true));
    if (!a) return;
    try {
      if (a === "undo" || a === "redo") { await looks.project(pid, a, { baseRevision: s.revision }); return openProjectLook(ctx, pid); }
      if (a === "say") return copy(ctx, `请继续制作作品 ${pid}。先用 studio.brief 读取这部作品的视觉创作指令，读完用 look.ack 回执，再动手。`, "已复制，去对话里粘贴发送");
      if (a === "ext") return copy(ctx, (await looks.project(pid, "context", { external: true })).text, "已复制，编号都已展开");
      if (a === "pick") { ctx.closeModal(); return (await import("./look-picker.js")).openLookPicker(ctx, { pid }); }
      if (a === "keep") return keepDialog(ctx, pid, r);
      if (a === "check") return drawCheck(ctx, pid, box.querySelector(".lk-check"));
    } catch (x) { ctx.toast(x.message, true); }
  };
}

async function drawCheck(ctx, pid, host) {
  host.innerHTML = "<p>正在核对…</p>";
  let d;
  try { d = await looks.project(pid, "evaluate"); } catch (e) { host.innerHTML = `<p class="lk-msg">${esc(e.message)}</p>`; return; }
  const done = (q) => d.answers.filter((a) => a.question === q.question && a.asset === q.asset).at(-1);
  host.innerHTML = `<div class="lk-check-cols"><section><h3>程序核对</h3><ul>${d.rules.map((r) => `<li class="${r.result}"><b>${RESULT[r.result]}</b> ${esc(r.name)}<small>${esc(r.detail)}</small></li>`).join("")}</ul></section>
    <section><h3>需要你看片判断</h3>${d.questions.map((q, i) => { const a = done(q); return `<form data-q="${i}"><p>${esc(q.question)}<small>${esc(q.name)}</small></p>${a ? `<p class="lk-fine">你的判断：${a.verdict === "ok" ? "符合" : `有偏差，${esc(a.note)}`}</p>` : `<div><button class="btn btn-sm" value="ok">符合</button><input class="input" name="note" aria-label="哪里不对" placeholder="有偏差时写一句哪里不对"><button class="btn btn-sm" value="off">有偏差</button>${q.asset ? `<label class="lk-fine"><input type="checkbox" name="suggest"> 同时建议改进这条资产</label>` : ""}</div>`}</form>`; }).join("")}</section></div>`;
  host.querySelectorAll("form").forEach((f) => { f.onsubmit = async (e) => {
    e.preventDefault();
    const q = d.questions[f.dataset.q];
    try { await looks.project(pid, "answer", { version: d.version, asset: q.asset, question: q.question, verdict: e.submitter?.value || "ok", note: f.elements.note.value, suggest: f.elements.suggest?.checked }); drawCheck(ctx, pid, host); } catch (x) { ctx.toast(x.message, true); }
  }; });
}
