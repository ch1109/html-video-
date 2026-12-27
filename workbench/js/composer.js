import { mountPlan, planNotes, planFiles } from "./shot-plan.js";
import { api, escapeHtml as esc } from "./api.js";
import { sayToAgent, isBench } from "./ui.js";
import { openLookPicker } from "./look-picker.js";
import { mixEntry, getMix, clearMix } from "./look-mix.js";
import "./style-motion.js";

const key = "avs.composer.v1";
let draft = {};
try { draft = JSON.parse(localStorage.getItem(key)) || {}; } catch { /* 私密浏览只在本页保留 */ }
let files = [];
let busy = false;
let specsOpen = false;
function save() {
  if(files.length) draft.pending = files.map(f=>f.name);
  const hint = document.querySelector("#draft-hint");
  try {
    localStorage.setItem(key, JSON.stringify(draft));
    if (hint) hint.textContent = "草稿已存到本机";
  } catch { if (hint) hint.textContent = "仅当前页面保留，刷新前请复制内容"; return false; }
}
export const previewText = () => draft.brief?.trim().slice(0, 12) || "";
export function useStyle(ctx, s, source = "") {
  if (busy || draft.taskId) return ctx.toast("请先在首页完成素材上传", true);
  draft.styleRef = s?.ref || "";
  draft.styleLabel = s?.plate?.name || s?.name || s?.ref || "";
  draft.source = source;
  save();
  ctx.navigate("inbox", null, true, { start: 1 });
}
export function reuseProject(ctx, p) {
  useStyle(ctx, null, `参考作品《${p.title || p.projectId}》（${p.projectId}）的节奏与视觉风格`);
}
export function handoff(ctx, task) {
  const line = task.say || `请制作任务 ${task.id}《${task.title}》，先读取任务单里的需求、风格和素材。`;
  sayToAgent(ctx, { title: "已保存，还没开始", lead: "把这句话发到当前项目的 AI 对话里，才会开始做：", line, after: "发送后，在「制作进度」查看 AI 是否已接手。" });
  const ok = document.getElementById("say-ok");
  ok.textContent = "查看制作进度";
  ok.addEventListener("click", () => ctx.navigate("tasks", null, true, { focus: task.id }));
}
const examples = ["给第一次做跨境电商的人讲清楚，为什么收款少了 100 元。用一张账单讲完，先看分镜。", "做一条 30 秒竖屏短片，用一颗豆子从烘焙到出杯的过程介绍咖啡店。", "用动画解释月食是怎样发生的，让小学生能一眼看懂地球和月亮的位置。"];
const goals = { full: "完整初稿", storyboard: "先看分镜", sample: "先做小样" };
const voices = { "": "交给 AI 判断", placeholder: "占位配音", "user-audio": "使用我的录音", none: "无需配音" };
const options = (values, chosen) => Object.entries(values).map(([k,v]) => `<option value="${k}" ${k === chosen ? "selected" : ""}>${v}</option>`).join("");

/** 「设置」按钮上写出已经定下的，没定的交给 AI。 */
const chosen = () => [draft.lookLabel, draft.styleLabel, draft.aspect, draft.targetSec && `${draft.targetSec} 秒`, draft.voice && voices[draft.voice],
  draft.firstDeliverable && draft.firstDeliverable !== "full" && goals[draft.firstDeliverable]].filter(Boolean).join(" · ") || "都交给 AI 判断";

export function mountComposer(host, ctx) {
  const mine = ctx.state.projectsCache.filter(p => !isBench(p));
  const restart = () => mountComposer(host, ctx);
  if(draft.taskId && !files.length && draft.pending?.length){
    const saved=planFiles(draft).filter(f=>draft.pending.includes(f.name));
    if(saved.length===draft.pending.length)files=saved;
  }
  const missing = !files.length && draft.pending?.length;
  host.innerHTML = `
    <div class="studio-line"><h1 class="page-h">今天想做什么视频？</h1><small id="draft-hint">${draft.brief ? "已恢复本机草稿" : "从一句话开始"}</small></div>
    <form class="composer" id="creation-form">
      <fieldset ${busy || draft.taskId ? "disabled" : ""}>
        <textarea name="brief" id="idea" rows="3" required aria-label="创作想法或脚本" placeholder="写下想法或粘贴脚本。例如，给小店老板讲清一笔跨境收款为什么少了 100 元…">${esc(draft.brief || "")}</textarea>
        <div class="studio-actions">
          <button type="button" class="btn btn-sm" id="add-file">＋ 添加素材</button>
          <input type="file" hidden multiple id="attachments">
          <button type="button" class="btn btn-sm" id="specs-toggle" aria-expanded="${specsOpen}" aria-controls="studio-specs">设置 · <span>${esc(chosen())}</span></button>
          <button type="button" class="btn btn-sm" id="make-shots" ${draft.brief ? "" : "hidden"}>生成分镜图</button>
          <button class="btn btn-primary" type="submit">保存任务</button>
        </div>
        <div id="studio-specs" ${specsOpen ? "" : "hidden"}>
          <label>画幅<select name="aspect" class="select">${options({"":"交给 AI 判断","9:16":"竖屏 9:16","16:9":"横屏 16:9","1:1":"方形 1:1","4:5":"竖屏 4:5"},draft.aspect)}</select></label>
          <label>时长（秒）<input name="targetSec" type="number" min="1" class="input" value="${esc(draft.targetSec || "")}" placeholder="交给 AI 判断"></label>
          <label>配音<select name="voice" class="select">${options(voices,draft.voice)}</select></label>
          <label>先交什么<select name="firstDeliverable" class="select">${options(goals,draft.firstDeliverable)}</select></label>
          <label>风格<select class="select" id="fast-style"><option>载入风格…</option></select></label>
          <div class="studio-links"><button type="button" id="pick-look">去灵感库挑</button><button type="button" id="pick-style">${esc(draft.styleLabel || "选择风格")}</button><button type="button" id="import-script">导入脚本</button><input hidden id="script-file" type="file" accept=".txt,.md,.srt,.vtt"><button type="button" id="use-ref">参考视频</button><button type="button" id="reuse-work">沿用已有作品</button><button id="plan-example" type="button">试试示例脚本</button></div>
        </div>
        <div id="reference-field" ${draft.reference ? "" : "hidden"}><input class="input" name="reference" aria-label="参考片及想借鉴的细节" placeholder="参考片名称、链接或想借鉴的细节，也可用「添加素材」上传" value="${esc(draft.reference || "")}"></div>
      </fieldset>
      <div class="studio-tags">${draft.look ? `<button type="button" data-unlook>${esc(draft.lookLabel)} ×</button>` : ""}${draft.source || draft.styleRef ? `<button type="button" data-unset="style">${esc(draft.source || draft.styleLabel)} ×</button>` : ""}
      ${files.map((f,i)=>`<button type="button" data-remove-file="${i}">${esc(f.name)} ×</button>`).join("")}</div>
      ${missing ? `<p>刷新后请重新选择文件：${esc(draft.pending.join("、"))} <button type="button" class="btn" id="reselect">重新选择</button> <button type="button" class="btn" id="omit">不附加这些文件</button></p>` : ""}
      <p id="creation-status" role="status">${draft.taskId ? "任务已保存，素材尚未上传完成。" : ""}</p>
      ${draft.taskId ? `<button type="button" class="btn btn-primary" id="resume-upload" ${missing || busy ? "disabled" : ""}>${files.length ? "继续上传" : "查看制作指令"}</button>` : ""}
    </form>
    <section id="shot-plan" ${busy || draft.taskId ? "hidden" : ""}></section>
    ${!mine.length ? `<div class="starter-examples">${examples.map((x,i)=>`<button data-example="${i}">${esc(x)}</button>`).join("")}</div>` : ""}`;
  const $ = sel => host.querySelector(sel);
  const form = $("form"), idea = $("#idea"), status = $("#creation-status");
  const keep = () => { const kept = save(); $("#specs-toggle span").textContent = chosen(); return kept; };
  form.oninput = () => { Object.assign(draft, Object.fromEntries(new FormData(form))); keep(); };
  const staleBoard = busy || draft.taskId ? () => false : mountPlan(host,ctx,draft,keep);
  const insert = text => { idea.value += (idea.value ? "\n" : "") + text; form.oninput(); idea.focus(); };
  host.querySelectorAll("[data-example]").forEach(b => b.onclick = () => insert(examples[b.dataset.example]));
  $("#import-script").onclick = () => $("#script-file").click();
  $("#script-file").onchange = async e => {
    try { const f = e.target.files[0]; if (f) insert(await f.text()); }
    catch { ctx.toast("读取失败，请把脚本粘贴进输入框",true); }
  };
  $("#use-ref").onclick = () => { $("#reference-field").hidden=false; form.elements.reference.focus(); };
  $("#reuse-work").onclick = () => {
    const works = ctx.state.projectsCache.filter(p=>!p.archived);
    ctx.openModal("沿用哪部作品的风格？", `<div class="reuse-list">${works.map((p,i)=>`<button class="btn" data-reuse="${i}">${esc(p.title || p.projectId)}</button>`).join("") || "还没有作品。可先在风格库选一种风格。"}</div>`);
    document.querySelectorAll("[data-reuse]").forEach(b=> b.onclick=()=>{ctx.closeModal();reuseProject(ctx,works[b.dataset.reuse]);});
  };
  $("#specs-toggle").onclick = e => { specsOpen = !specsOpen; $("#studio-specs").hidden = !specsOpen; e.currentTarget.setAttribute("aria-expanded",String(specsOpen)); };
  $("#pick-look").onclick = () => openLookPicker(ctx, { onChoose: (names, picked) => {
    const m = picked?.mix || getMix();
    const exclude = [...new Set([...(m.exclude || []), ...(picked?.exclude || [])])];
    const note = picked?.note ?? m.note ?? "";
    draft.look = picked?.look || { entries: [mixEntry()], locks: m.locks.map((dim) => ({ dim })), note, exclude };
    if (!draft.look.exclude) draft.look.exclude = exclude;
    draft.lookLabel = Array.isArray(names) ? names.filter(Boolean).join(" + ") : String(names || "");
    clearMix(); save(); restart();
  } });
  if ($("[data-unlook]")) $("[data-unlook]").onclick = () => { delete draft.look; delete draft.lookLabel; save(); restart(); };
  $("#pick-style").onclick = () => ctx.navigate("assets");
  if ($("[data-unset]")) $("[data-unset]").onclick = () => useStyle(ctx,null);
  const attach = $("#attachments");
  attach.disabled = false;
  form.append(attach);
  $("#add-file").onclick = () => attach.click();
  if (missing) {
    $("#reselect").onclick = () => attach.click();
    $("#omit").onclick = () => { draft.pending = []; save(); restart(); };
  }
  attach.onchange = () => {
    if (!attach.files.length) return;
    files.push(...attach.files); save(); restart();
  };
  host.querySelectorAll("[data-remove-file]").forEach(b=>b.onclick=()=>{files.splice(Number(b.dataset.removeFile),1);draft.pending=[];save();restart();});
  if (draft.taskId || busy) host.querySelectorAll(".studio-links button,[data-example],[data-unset],[data-unlook]").forEach(b=>b.disabled=true);
  if (busy) host.querySelectorAll("button,input,textarea,select").forEach(b=>b.disabled=true);
  async function submit(payload) {
    if (busy) return;
    busy=true;
    ctx.closeModal();
    host.querySelectorAll("button,input,textarea,select").forEach(b=>b.disabled=true);
    let error = "";
    try {
      if (!draft.taskId) {
        status.textContent="正在创建任务…";
        // 内容没变就沿用同一个编号重试：上次其实建好了，也不会多出一条任务
        const sig = JSON.stringify(payload);
        if (draft.request?.sig !== sig) draft.request = { id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, sig };
        save();
        const task = await api.createTask({ ...payload, requestId: draft.request.id });
        if (!task.id) throw new Error("请在制作进度中核对建单结果");
        draft.taskId=task.id; draft.taskTitle=task.title; draft.taskSay=task.workState?.primary?.say;
        files.push(...planFiles(draft));save();
      }
      while (files.length) {
        status.textContent=`正在上传 ${files[0].name}，还剩 ${files.length} 个文件`;
        const data = new FormData(); data.append("file", files[0]);
        await api.uploadTaskMaterial(draft.taskId, data);
        files.shift(); draft.pending=[]; save();
      }
      const task = {id:draft.taskId,title:draft.taskTitle,say:draft.taskSay};
      draft={}; save();
      if (ctx.state.route === "inbox") handoff(ctx,task);
      else ctx.toast("任务已保存，请在制作进度复制制作指令");
    } catch (err) { error = err.message || "保存失败，请重试"; }
    finally {
      busy=false;
      const current=document.getElementById("composer-root");
      if (current) mountComposer(current,ctx);
      if (error) {
        const note=document.getElementById("creation-status");
        if(note) note.textContent=error;
        ctx.toast(error,true);
      }
    }
  }
  if ($("#resume-upload")) $("#resume-upload").onclick = () => submit();
  form.onsubmit = e => {
    e.preventDefault();
    if (busy || draft.taskId) return;
    if (missing) {status.textContent="请选择要上传的文件，或移除附件。"; return;}
    const brief = idea.value.trim();
    if (!brief) { idea.focus(); status.textContent="先写一句想做的内容"; return; }
    if(staleBoard()){status.textContent="请先更新分镜图，让镜头与最新脚本一致。"; $("#make-shots").focus();return;}
    const plan=planNotes(draft);
    const reference = [draft.source,draft.reference].filter(Boolean).join("\n");
    const notes = [plan,reference, !draft.aspect && "画幅由 AI 按内容决定，系统预填画幅可调整", !draft.voice && "配音由 AI 按内容决定，系统预填占位配音可调整"].filter(Boolean).join("\n");
    const summary = [draft.aspect || "AI 选择画幅", draft.targetSec ? draft.targetSec+" 秒" : "AI 决定时长", "配音 · "+voices[draft.voice || ""], goals[draft.firstDeliverable || "full"]];
    ctx.openModal("确认创作需求", `<form id="confirm-idea" class="form-stack"><label>作品名称<input name="title" required class="input" maxlength="120" value="${esc(brief.split("\n")[0].slice(0,32))}"></label><p class="brief-box">${esc(brief)}</p><p>${esc(summary.join(" · "))}</p><p>${esc([draft.lookLabel || draft.styleLabel || "AI 选择风格",reference,...files.map(f=>f.name)].filter(Boolean).join(" · "))}</p>${plan ? `<details class="plan-summary"><summary>随任务提交 ${draft.board.shots.length} 镜${draft.board.shots.some(s=>s.art)?"（含参考画稿）":""} · 查看选稿和意见</summary><p>${esc(plan)}</p></details>` : ""}<p>建单后需要把制作指令发到 AI 对话里，才会开始制作。</p><div class="form-foot"><button class="btn" type="button" id="revise-idea">继续编辑</button><button class="btn btn-primary">确认并创建任务</button></div></form>`);
    document.getElementById("revise-idea").onclick=ctx.closeModal;
    document.getElementById("confirm-idea").onsubmit=event=>{
      event.preventDefault();
      submit({ title:event.target.elements.title.value.trim(),brief,reference,notes,styleRef:draft.styleRef,...(draft.look ? { look:draft.look } : {}),aspect:draft.aspect,voice:draft.voice,targetSec:draft.targetSec,firstDeliverable:draft.firstDeliverable });
    };
  };
  if (ctx.state.params.start) idea.focus({preventScroll:true});
}

export async function inspiration(host, ctx) {
  const {styles=[]}=await api.listStyles();
  if (!host.isConnected) return;
  const plates=styles.filter(s=>s.plate);
  const choices=[1,5,12,30].map(i=>plates.find(s=>s.plate.index===i)).filter(Boolean);
  for(const s of choices){
    const b=document.createElement("button");
    b.innerHTML=`<canvas width="270" height="480"></canvas><span>${esc(s.plate.name)} · ${s.locked ? "正式" : "试用"}</span>`;
    host.append(b);
    const draw=createStylePlate(b.firstElementChild,s.plate.index,s.palette);
    const data={value:previewText() || "100",title:s.plate.name,kicker:s.plate.english.toUpperCase(),headline:s.plate.use,tag:s.plate.group,badge:"✦"};
    draw(.56,data,true);
    b.onclick=()=>useStyle(ctx,s);
  }
}
