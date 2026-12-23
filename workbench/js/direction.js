import { api, escapeHtml as esc } from "./api.js";
import { clock, ver } from "./words.js";
import { userText } from "./ui.js";
import { loadCinema } from "./cinema.js";
import { directorTrials } from "./director-trials.js";
import { cinemaDesk } from "./cinema-desk.js";
import { drawArt } from "./art-film.js";
import { cutRoom } from "./cut-room.js";
import { artDesk } from "./art-desk.js";
import { drawBoard } from "./draw-board.js";

const sizes = { "9:16": [432, 768], "16:9": [768, 432], "1:1": [768, 768], "4:5": [614, 768] };
const formats = Object.keys(sizes).map((a) => `<option value="${a}">${a}</option>`).join("");
const scopeNames = { global: "所有视频", aspect: "同画幅", style: "同风格", project: "仅此项目" };

export async function openTaste(ctx, source = null) {
  ctx.openModal(source ? "记住这一刻的偏好" : "我的创作偏好", '<div id="taste-panel">正在读取…</div>');
  const host = document.getElementById("taste-panel");
  let data;
  try { data = await api.preferences(); }
  catch (err) { host.textContent = err.message; return; }
  if (!host.isConnected) return;
  host.innerHTML = `
    <p class="wz-muted">只有你在这里保存的做法才会进入偏好列表。AI 开工时会参考已启用的条目，本次要求优先。</p>
    ${source ? `<form id="pref-form" class="form-stack">
      <strong>${userText(source.title)} · ${ver(source.version)} · ${clock(source.timeSec)}</strong>
      <div class="pref-fields">
        <select class="select" name="direction" aria-label="意向"><option value="keep">保留</option><option value="avoid">避免</option></select>
        <select class="select" name="category" aria-label="类别">${data.categories.map((name) => `<option>${esc(name)}</option>`).join("")}</select>
        <select class="select" name="scope" aria-label="适用范围"><option value="project">仅此项目</option>
          ${source.style ? '<option value="style">同风格</option>' : ""}<option value="aspect">同画幅</option><option value="global">所有视频</option></select>
      </div>
      <textarea class="textarea" aria-label="偏好内容" rows="2" name="note" required maxlength="300" placeholder="例如，结尾让数字停留两秒，给人读完的时间"></textarea>
      <div class="form-foot"><button class="btn btn-primary" type="submit">保存偏好</button></div>
    </form>` : ""}
    <div role="status" id="pref-message"></div>
    <div id="pref-rows"></div>`;
  const message = host.querySelector("#pref-message");
  let busy = false;
  const draw = () => {
    const items = data.items;
    host.querySelector("#pref-rows").innerHTML = items.length ? `
      <h3 class="wz-h">已启用 ${items.filter((r) => r.active).length} / ${items.length}</h3>
      ${items.map((r, i) => `<article class="pref-note" data-row="${i}">
        <div><strong>${r.direction === "keep" ? "保留" : "避免"} · ${esc(r.category)}</strong>
          <span class="wz-muted"> ${esc(scopeNames[r.scope])}${r.scope === "aspect" ? " " + esc(r.target) : ""}${r.active ? "" : " · 已暂停"}</span>
          ${userText(r.note, "p")}<button class="wz-link" type="button" data-action="go">${userText(r.title)} · ${ver(r.version)} · ${clock(r.timeSec)}</button>
        </div>
        <div class="pref-actions"><button class="btn btn-sm" type="button" data-action="${r.active ? "pause" : "resume"}">${r.active ? "暂停" : "恢复"}</button>
          <button class="btn btn-sm" type="button" data-action="edit-note">修改</button><button class="btn btn-sm" type="button" data-action="ask">删除</button></div>
      </article>`).join("")}` : '<p class="empty-note">还没有保存的偏好。看片时暂停，在「更多看片工具」里点「记住这一刻」。</p>';
  };
  const change = async (payload) => {
    if (busy) return;
    busy = true;
    message.textContent = "正在保存…";
    try {
      data = await api.updatePreferences({ ...payload, revision: data.revision });
      draw();
      if (payload.action === "add") host.querySelector("textarea").value = "";
      message.textContent = payload.action === "remove" ? "已删除" : "偏好已更新";
    } catch (err) { message.textContent = err.message; }
    finally { busy = false; }
  };
  host.querySelector("form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const { projectId, version, sha256, timeSec } = source;
    change({ action: "add", projectId, version, sha256, timeSec, ...Object.fromEntries(new FormData(e.target)) });
  });
  host.onclick = async (event) => {
    const editButton=event.target.closest('[data-action="edit-note"]');
    if(editButton && !busy){
      const article=editButton.closest('[data-row]');
      const item=data.items[Number(article.dataset.row)];
      const input=document.createElement('textarea');
      input.className='textarea';input.maxLength=300;input.value=item.note;input.setAttribute('aria-label','修改偏好');
      const save=document.createElement('button');save.className='btn btn-primary btn-sm';save.type='button';save.textContent='保存修改';
      save.onclick=()=>change({action:'edit',id:item.id,note:input.value});
      const cancel=document.createElement('button');cancel.className='btn btn-sm';cancel.textContent='取消';cancel.type='button';cancel.onclick=draw;
      article.replaceChildren(input,save,cancel);input.focus();return;
    }
    const button = event.target.closest("[data-action]");
    if (!button || busy) return;
    const r = data.items[Number(button.closest("[data-row]").dataset.row)];
    const action = button.dataset.action;
    if (action === "ask") {
      button.dataset.action = "remove";
      button.textContent = "确认删除";
      return;
    }
    if (action === "go") {
      try {
        const detail = await api.getProject(r.projectId);
        if (!host.isConnected) return;
        if (!detail.exports.some((e) => e.version === r.version && e.sha256 === r.sha256)) {
          message.textContent = "原片缺失或记录已变，无法定位。";
          return;
        }
        ctx.closeModal();
        ctx.navigate("watch", r.projectId, true, { v: r.version, t: r.timeSec });
      } catch (err) { message.textContent = err.message; }
      return;
    }
    change({ action, id: r.id });
  };
  draw();
}

function reviewTrial(parent,url,audit,pause) {
  if(!audit)return;
  const panel=document.createElement("details");
  panel.className="scene-audit";
  const title=document.createElement("summary");
  title.textContent="自动审片 · "+audit.frames+" 帧 · "+audit.total+" 处回看";
  panel.append(title);
  const note=document.createElement("p");
  note.textContent="按主体区域亮度变化和重音时长筛查，未判断语义与美感。最多列出 60 处。";
  const movie=document.createElement("video");
  movie.controls=true;movie.preload="none";movie.src=url;
  movie.onplay=()=>pause?.();
  panel.ontoggle=()=>{if(!panel.open)movie.pause();};
  panel.append(note,movie);
  if(audit.art?.length){
    const group=document.createElement("details");
    const head=document.createElement("summary");head.textContent="重音帧 · 焦点、构图与色彩";
    group.append(head);
    const info=document.createElement("p");
    info.textContent="点击跳至重音。细节为焦点区域与周围的平均灰度差，数值受纹理影响。横向重心从画面左端计算，红蓝差为正时偏暖。";
    group.append(info);
    for(const r of audit.art){
      const btn=document.createElement("button");
      btn.className="wz-tc";
      const ratio=r.edgeCenterX==null?"—":Math.round(100*r.edgeCenterX)+"%";
      btn.textContent="镜 "+(r.shot+1)+" · "+(r.point?"焦内 / 周围 "+(r.focusDetail??"—")+" / "+r.outsideDetail:"未指定焦点")
        +(r.focusLuma!=null?" · "+(r.point?"焦区":"中心")+"亮度 / 周围 "+r.focusLuma+" / "+r.outsideLuma:"")
        +" · 重心 "+ratio+" · 红蓝差 "+r.redMinusBlue+" · 近白 "+r.whitePercent+"%";
      btn.onclick=()=>{pause?.();movie.pause();movie.currentTime=(r.frame+.25)/audit.fps;movie.scrollIntoView({block:"nearest"});};
      group.append(btn);
    }
    panel.append(group);
  }
  for(const issue of audit.issues){
    const button=document.createElement("button");
    button.type="button";button.className="wz-tc";
    button.textContent="镜 "+(issue.shot+1)+" · 第 "+issue.frame+" 帧　"+issue.detail;
    button.onclick=()=>{
      pause?.();movie.pause();movie.currentTime=(issue.frame+.25)/audit.fps;
      movie.scrollIntoView({block:"nearest"});
    };
    panel.append(button);
  }
  parent.append(panel);
}

function bindExport(host, pid, action, params, pause, sourceHash, openTrial) {
  const btn = host.querySelector(".direction-export");
  const out = host.querySelector(".direction-result");
  const pick = host.querySelector("select");
  const restore = btn.textContent;
  const recent = document.createElement("div");
  recent.className = "direction-result direction-recent";
  host.append(recent);
  let running = false;
  async function recover() {
    if (!host.isConnected || running) return;
    try {
      const { jobs } = await api.listJobs();
      if (!host.isConnected || running) return;
      const matches = jobs.filter((j) => j.projectId === pid && j.action === action);
      const pending = matches.some((j) => j.status === "running");
      const links = new Map(), drafts = new Map(), reports=new Map();
      for (const j of matches) {
        if (j.status !== "done" || !j.artifactUrl || !j.metrics?.size) continue;
        const m = j.metrics;
        if (action === "reframe" ? m.sourceVersion !== params.version || m.sourceSha256 !== sourceHash
                                : m.revision !== params.revision) continue;
        if(m.sceneAudit)reports.set(j.artifactUrl,m.sceneAudit);
        const size = m.size.join(" × ");
        if (openTrial && m.studioTrial) {
          if (drafts.size<3) drafts.set(j.artifactUrl,m.studioTrial);
        } else if (!links.has(size)) links.set(size, j.artifactUrl);
      }
      recent.innerHTML = (pending ? "<span>后台正在生成，请稍候…</span>" : "")
        + (links.size ? "<span>最近生成</span>" : "")
        + Array.from(links, ([size, url]) => `<a class="wz-link" href="${esc(url)}" download>下载 ${esc(size)}</a>`).join("");
      for (const [url,settings] of drafts) {
        const link=document.createElement("a"),edit=document.createElement("button");
        link.href=url;link.download="";link.className="wz-link";
        link.textContent="试拍 "+(Array.from(drafts.keys()).indexOf(url)+1)+" · 下载";
        edit.className="btn btn-sm";edit.textContent="打开试拍设置";
        edit.onclick=()=>openTrial(settings);
        recent.append(link,edit);
        reviewTrial(recent,url,reports.get(url),pause);
      }
      for(const url of links.values())reviewTrial(recent,url,reports.get(url),pause);
      if (pending) setTimeout(recover, 1200);
    } catch { /* 近期记录读取失败时仍可发起导出。 */ }
  }
  recover();
  btn.onclick = async () => {
    if (running) return;
    running = true;
    pause?.();
    btn.disabled = pick.disabled = true;
    btn.textContent = "正在生成…";
    out.textContent = "可关闭窗口，稍后回到这里下载。";
    try {
      const quality=host.querySelector("#board-hd")?.checked ? {quality:"hd"} : {};
      let { job } = await api.runJob(action, pid, { ...params, ...quality, aspect: pick.value });
      while (job.status === "running" && host.isConnected) {
        await new Promise((resolve) => setTimeout(resolve, 650));
        ({ job } = await api.getJob(job.id));
      }
      if (!host.isConnected) return;
      if (job.status !== "done" || !job.artifactUrl) throw new Error(job.failure?.message || "生成失败，请查看后台任务。");
      const m = job.metrics;
      out.innerHTML = `<span>${m.size.join(" × ")} · ${m.frames} 帧 ${m.shots ? "· 复用 " + m.reused + " / " + m.shots + " 段" : ""}</span>
        <a class="btn btn-primary btn-sm" href="${esc(job.artifactUrl)}" download>下载 MP4</a>`;
      reviewTrial(out,job.artifactUrl,m.sceneAudit,pause);
      if (action === "reframe") {
        const v = host.querySelector("video");
        v.src = job.artifactUrl;
        v.hidden = false;
      }
    } catch (err) { out.textContent = err.message; }
    finally { btn.disabled = pick.disabled = running = false; btn.textContent = restore; }
  };
}

export function openFormats(ctx, pid, version, sourceHash) {
  ctx.openModal("适配其他画幅", `<section id="formats-panel">
    <p class="wz-muted">从${ver(version)}生成独立副本。保留完整画面并用模糊背景填满留白。请在发布前检查文字大小和平台遮挡。</p>
    <div class="direction-tools"><select class="select" aria-label="目标画幅">${formats}</select>
    <button class="btn btn-primary direction-export" type="button">生成画幅副本</button></div>
    <video controls playsinline hidden></video>
    <div class="direction-result" role="status"></div></section>`);
  const host = document.getElementById("formats-panel");
  host.querySelector("select").onchange = () => {
    const v = host.querySelector("video");
    v.pause(); v.hidden = true;
    host.querySelector(".direction-result").textContent = "";
  };
  bindExport(host, pid, "reframe", { version }, null, sourceHash);
}

export async function openBoard(ctx, pid, start = 0, compare = false) {
  ctx.openModal("导演预演", '<div id="board-panel">正在整理已保存的分镜和口播…</div>');
  const host = document.getElementById("board-panel");
  let data;
  try { data = await api.animatic(pid); }
  catch (err) { host.textContent = err.message; return; }
  if (!host.isConnected) return;
  // 服务尚未重启时仍能打开旧版节奏预演。
  data.art ||= { cards: [], routes: {}, route: "board" };
  if (compare && data.art.cards.length) return artDesk(ctx, data, start, n => openBoard(ctx, pid, n));
  host.closest(".modal-dialog").classList.add("modal-wide");
  const { fps, totalFrames: total, shots } = data;
  let failure="";
  if(data.art.route==="cinema"){
    try { await loadCinema(); }
    catch(e) { failure=e.message; }
    if(!host.isConnected)return;
  }
  const from = { estimated: "脚本估时", aligned: "按台词分段", storyboard: "已保存的分镜", "timing-acts": "场次时间" };
  host.innerHTML = `
    <div class="direction-tools">
      <span>${from[data.source]} · ${shots.length} 段 · ${clock(total / fps)}</span>
      <button type="button" id="board-art" class="btn btn-sm" ${data.art.cards.length ? "" : "hidden"}>美术选稿</button>
      ${data.art.studio&&data.art.cards.length?'<button type="button" class="btn btn-sm" id="board-cinema">三维摄影棚</button>':""}
      ${data.art.studio&&data.art.cards.length?'<button class="btn btn-sm" id="board-trials">导演选稿</button>':""}
      ${!failure&&data.art.joins?.length ? '<button type="button" id="board-cuts" class="btn btn-sm">转场试修</button>' : ""}
      <select class="select" aria-label="预演画幅"><option value="original">原画幅</option>${formats}</select>
      <label><input type="checkbox" id="board-hd"> 高清 · 长边 1920</label>
      <button type="button" class="btn btn-sm direction-export" ${data.readonly ? "disabled" : ""}>导出预演 MP4</button>
    </div>
    <div class="board-grid">
      <div>
        <div class="board-stage"><canvas aria-label="分镜节奏示意"></canvas></div>
        <p class="wz-muted">预演草图，不是成片。</p>
        <div class="wz-controls">
          <button type="button" class="btn btn-primary btn-sm" id="board-play">播放</button>
          <input type="range" aria-label="预演时间" min="0" max="${total-1}" step="1" value="0">
          <time class="wz-time"></time>
        </div>
        <div class="wz-tool-row">
          <label><input type="checkbox" id="board-loop"> 循环本镜</label>
          ${data.audio ? '<label><input type="checkbox" id="board-sound" checked> 播放配音</label><audio preload="auto"></audio>' : ""}
        </div>
      </div>
      <div class="board-side">
        <p class="wz-muted">${failure?esc(failure)+" 暂用节奏示意。":data.art.route==="cinema"?"已选「三维摄影棚」。":data.art.routes[data.art.route] ? "已选「"+esc(data.art.routes[data.art.route].name)+"」。" : "当前为节奏示意。"}${data.art.cards.length ? "点「美术选稿」对比同一镜的三种设计。" : ""}预演使用当前工程，最终画面以成片为准。</p>
        ${[...data.warnings, data.readonly].filter(Boolean).map((w) => `<p class="warn-note">${esc(w)}</p>`).join("")}
        <div class="board-list">${shots.map((s, i) => `<button type="button" data-shot-index="${i}">
          <time>${clock(s.startFrame/fps)}</time><span>${userText(s.title)}
          <small>${((s.endFrameExclusive - s.startFrame) / fps).toFixed(1)} 秒${s.cues.length ? " · " + s.cues.length + " 个动作点" : ""}</small></span>
        </button>`).join("")}</div>
        <div class="board-cues"></div>
      </div>
    </div>
    <div class="direction-result" role="status"></div>`;
  const $ = (q) => host.querySelector(q);
  const canvas = $("canvas"), scrub = $("input[type=range]"), play = $("#board-play");
  const audio = $("audio");
  const offset = (data.audio?.offsetFrames || 0) / fps;
  let current = start, active = -1, playing = false, raf = 0, anchor = 0, waiting = false;
  if (audio) {
    audio.src = `/files/projects/${encodeURIComponent(pid)}/${data.audio.path.split("/").map(encodeURIComponent).join("/")}?v=${data.audio.sha256}`;
    $("#board-sound").onchange = () => { audio.muted = !$("#board-sound").checked; };
  }
  function paint(n) {
    current = Math.max(0, Math.min(total - 1, Math.floor(n)));
    const i = shots.findIndex((s) => current < s.endFrameExclusive);
    const s = shots[i];
    if (i !== active) {
      active = i;
      host.querySelectorAll("[data-shot-index]").forEach((b, j) => b.setAttribute("aria-current", String(j === i)));
      const btn = $(`[data-shot-index="${i}"]`);
      const list = $(".board-list");
      if (btn.offsetTop < list.scrollTop || btn.offsetTop + btn.offsetHeight > list.scrollTop + list.clientHeight) {
        list.scrollTop = btn.offsetTop - list.clientHeight / 3;
      }
      $(".board-cues").innerHTML = s.cues.map((c) => `<button class="wz-tc" type="button" data-frame="${c.frame}">${clock(c.frame / fps)} ${esc(c.label || c.anchorText || c.name || "动作")}</button>`).join("");
    }
    if (!failure && s.direction && data.art.route !== "board") drawArt(canvas,s,current,fps,data.art.route);
    else drawBoard(canvas, s, current, fps);
    scrub.value = current;
    $(".wz-time").textContent = clock(current / fps);
  }
  function pause() {
    playing = false;
    cancelAnimationFrame(raf);
    audio?.pause();
    play.textContent = "播放";
  }
  function startSound() {
    waiting = false;
    if (!audio || current / fps - offset >= data.audio.durationSec) return;
    if (current / fps < offset) { waiting = true; return; }
    audio.currentTime = current / fps - offset;
    audio.play().catch((err) => {
      if (err.name !== "AbortError" && host.isConnected) ctx.toast("配音无法播放，继续无声预演。", true);
    });
  }
  function seek(n) {
    paint(n);
    anchor = performance.now() - current * 1000 / fps;
    if (playing) { audio?.pause(); startSound(); }
  }
  function tick() {
    if (!playing || !host.isConnected) { pause(); return; }
    let frame = (performance.now() - anchor) * fps / 1000;
    if (audio && !audio.paused && !audio.ended && !audio.seeking) {
      frame = (audio.currentTime + offset) * fps;
      anchor = performance.now() - frame * 1000 / fps;
    }
    if ($("#board-loop").checked && frame >= shots[active].endFrameExclusive) seek(shots[active].startFrame);
    else if (frame >= total) { paint(total - 1); pause(); return; }
    else if (Math.floor(frame) !== current) paint(frame);
    if (waiting && current / fps >= offset) startSound();
    raf = requestAnimationFrame(tick);
  }
  play.onclick = () => {
    if (playing) return pause();
    playing = true;
    play.textContent = "暂停";
    seek(current === total - 1 ? 0 : current);
    tick();
  };
  scrub.oninput = () => seek(Number(scrub.value));
  host.onclick = (e) => {
    const button = e.target.closest("[data-shot-index], [data-frame]");
    if (button) seek(button.hasAttribute("data-frame") ? Number(button.dataset.frame) : shots[Number(button.dataset.shotIndex)].startFrame);
  };
  const resize = () => {
    [canvas.width, canvas.height] = sizes[$("select").value] || data.size;
    paint(current);
    $(".direction-result").textContent = "";
  };
  async function enterStudio(trial){
    pause();
    try {
      await loadCinema();
      if(host.isConnected) cinemaDesk(ctx,data,current,n=>openBoard(ctx,pid,n),trial);
    } catch(e) { $(".direction-result").textContent=e.message; }
  }
  $("#board-trials")?.addEventListener("click",()=>{
    pause();
    directorTrials(ctx,data,current,n=>openBoard(ctx,pid,n));
  });
  $("#board-cinema")?.addEventListener("click",()=>enterStudio());
  $("#board-cuts")?.addEventListener("click", () => {
    pause();
    cutRoom(ctx,data,current,n=>openBoard(ctx,pid,n));
  });
  $("#board-art").onclick = () => { pause(); artDesk(ctx, data, current, n => openBoard(ctx, pid, n)); };
  $("select").onchange = resize;
  resize();
  bindExport(host, pid, "export_animatic", { revision: data.revision }, pause, null, enterStudio);
}
