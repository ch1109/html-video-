/**
 * S15「看片」：一栏决策面板（这一版改了什么 → 我的意见 → 自动检查 → 决定按钮），
 * 以及「确认修改」模式（?mode=confirm：改之前 / 改之后并排）、验收与下载。
 * 复用已有接口：项目详情、意见（draft / submit）、qc-ack、批准、交付包、封面。完整功能在高级功能「完整审片台」。
 */
import { api, escapeHtml } from "./api.js";
import { chip, sayToAgent, userText } from "./ui.js";
import { aspectName, blockerSentence, clock, durText, fbState, qcSentence, styleName, ver, verNum } from "./words.js";

const SENT = new Set(["open", "reopened", "in_progress"]);

function isDraft(f) {
  return Boolean(f.draft);
}

function safeZoneSvg(w, h) {
  if (w > h) {
    return `<svg class="wz-safe" viewBox="0 0 1920 1080" preserveAspectRatio="none" aria-hidden="true">
      <rect x="192" y="108" width="1536" height="864" fill="none" stroke="rgba(223,54,40,.7)" stroke-width="3"/>
      <line x1="0" y1="910" x2="1920" y2="910" stroke="rgba(255,255,255,.5)" stroke-width="2" stroke-dasharray="8 8"/></svg>`;
  }
  return `<svg class="wz-safe" viewBox="0 0 1080 1920" preserveAspectRatio="none" aria-hidden="true">
    <rect x="76" y="156" width="928" height="1529" fill="none" stroke="rgba(200,168,107,.7)" stroke-width="3" stroke-dasharray="12 8"/>
    <rect x="76" y="1460" width="928" height="230" fill="rgba(223,54,40,.12)" stroke="rgba(223,54,40,.8)" stroke-width="3"/>
    <rect x="930" y="700" width="150" height="700" fill="rgba(223,54,40,.12)" stroke="rgba(223,54,40,.8)" stroke-width="3"/></svg>`;
}

export async function renderWatchView(el, ctx, seq = ctx.renderSeq) {
  const pid = ctx.state.activeProjectId;
  const params = ctx.state.params || {};
  if (!pid) {
    ctx.navigate("inbox");
    return;
  }
  let [detail, tasksRes, stylesRes] = await Promise.all([
    api.getProject(pid), api.listTasks().catch(() => ({ tasks: [] })), api.listStyles().catch(() => ({ styles: [] })),
  ]);
  if (seq !== ctx.renderSeq) return;
  const styles = stylesRes.styles || [];
  const task = (tasksRes.tasks || []).filter((t) => t.projectId === pid).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0] || null;
  const proj = detail.project || {};
  const del = proj.delivery || {};
  const W = Number(del.width || 1080);
  const H = Number(del.height || 1920);
  const fps = Number(del.fps || 30);
  const title = proj.title || pid;

  const exps = () => detail.exports || [];
  const latest = () => exps()[exps().length - 1] || null;
  let curVer = params.v && exps().some((e) => e.version === params.v) ? params.v : latest()?.version;
  let point = null;
  let pendingSec = 0;
  let safeOn = false;
  let confirmIdx = 0;
  let rejectedInRound = 0; // 这一轮确认里退回了几处：全部看完后才提示发给 Agent
  const backRoute = params.from === "videos" ? "videos" : "inbox";

  const fb = () => detail.feedback || [];
  const drafts = () => fb().filter(isDraft);
  const sent = () => fb().filter((f) => !isDraft(f) && SENT.has(f.status));
  const fixed = () => fb().filter((f) => f.status === "fixed").sort((a, b) => Number(a.timeSec) - Number(b.timeSec));
  const curExp = () => exps().find((e) => e.version === curVer) || latest();

  async function reload() {
    detail = await api.getProject(pid);
  }

  // ---------------------------------------------------------------- 外框
  function headHtml() {
    const meta = [aspectName(W, H), durText(detail.qc?.frames ? detail.qc.frames / fps : task?.projectView?.durationSec),
      styleName(proj.styleRef, styles)].filter(Boolean).join(" · ");
    const verBtns = exps().map((e) => `<button type="button" data-ver="${escapeHtml(e.version)}" class="${e.version === curVer ? "on" : ""}"
      aria-pressed="${e.version === curVer}">${escapeHtml(ver(e.version))}${e === latest() ? "（最新）" : ""}</button>`).join("");
    return `
      <button class="wz-back" type="button" id="wz-back">← 回到${backRoute === "videos" ? "全部视频" : "待我处理"}</button>
      <div class="wz-head">
        <div><h2 class="page-h">${userText(title)}</h2><p class="page-lede">${escapeHtml(meta)}</p></div>
        ${exps().length === 2 ? `<div class="seg-ver" role="group" aria-label="版本">${verBtns}</div>` : ""}
        ${exps().length > 2 ? `<label class="ver-pick"><span>版本</span><select class="select" id="wz-ver" aria-label="版本">
          ${exps().map((e) => `<option value="${escapeHtml(e.version)}"${e.version === curVer ? " selected" : ""}>${escapeHtml(ver(e.version))}${e === latest() ? "（最新）" : ""}</option>`).join("")}
        </select></label>` : ""}
      </div>`;
  }

  function draw() {
    if (!exps().length) {
      el.innerHTML = `<div class="page-wide">${headHtml()}<div class="empty-note">还没有生成视频。Agent 做好后会出现在「待我处理」。
        <button class="btn btn-sm" type="button" id="wz-to-tasks">看任务进度</button></div></div>`;
      el.querySelector("#wz-back").addEventListener("click", () => ctx.navigate(backRoute));
      el.querySelector("#wz-to-tasks")?.addEventListener("click", () => ctx.navigate("tasks"));
      return;
    }
    if (params.mode === "confirm" && fixed().length) {
      drawConfirm();
      return;
    }
    el.innerHTML = `
      <div class="page-wide">
        ${headHtml()}
        <div class="wz-grid">
          <div class="wz-left">
            <div class="wz-stage" style="--ar:${W} / ${H}">
              <div class="wz-frame" style="aspect-ratio:${W} / ${H}">
                <video id="wz-video" src="${escapeHtml(curExp().url)}" playsinline preload="metadata"></video>
                <div class="wz-layer" id="wz-layer" title="暂停后点画面，在那个位置记一条意见"></div>
                <div id="wz-safe-host"></div>
              </div>
            </div>
            <div class="wz-controls">
              <button class="btn btn-primary btn-sm" type="button" id="wz-play">播放</button>
              <input type="range" id="wz-scrub" min="0" max="1000" value="0" aria-label="播放进度">
              <span class="wz-time" id="wz-time">0:00.0</span>
            </div>
            <div class="wz-under">
              <span>暂停后点画面，就在那个位置记一条意见；或者 <button class="wz-link" type="button" id="wz-note-here">在这一刻记一条</button></span>
            </div>
            <details class="wz-tools">
              <summary>更多看片工具</summary>
              <div class="wz-tool-row">
                ${exps().length > 1 ? `<button class="btn btn-sm" type="button" id="wz-cmp">和上一版并排看</button>` : ""}
                <button class="btn btn-sm" type="button" data-step="-1">后退一帧</button>
                <button class="btn btn-sm" type="button" data-step="1">前进一帧</button>
                <button class="btn btn-sm" type="button" data-rate="0.5">慢放</button>
                <button class="btn btn-sm" type="button" data-rate="1">正常速度</button>
                <button class="btn btn-sm" type="button" id="wz-safe">显示平台遮挡区</button>
                <button class="btn btn-sm" type="button" id="wz-cover">用这一帧当封面</button>
                <button class="btn btn-sm" type="button" id="wz-desk">在分镜精修中打开此处</button>
                <button class="btn btn-sm" type="button" id="wz-full">在完整审片台打开</button>
              </div>
            </details>
          </div>
          <aside class="wz-panel" aria-label="这一版">
            <div class="wz-scroll">
              ${changesHtml()}
              <section class="wz-sec" id="wz-notes">${notesHtml()}</section>
              <section class="wz-sec" id="wz-qc">${qcHtml()}</section>
            </div>
            <div class="wz-decide" id="wz-decide">${decideHtml()}</div>
          </aside>
        </div>
      </div>`;
    bindMain();
  }

  // ---------------------------------------------------------------- 右栏各段
  function changesHtml() {
    const e = curExp();
    const isLatest = e === latest();
    const note = (isLatest && task?.status === "delivered" && task.deliveredVersion === e.version && task.deliveryNote)
      || e.changes || (verNum(e.version) === 1 ? "第一版。" : "");
    const voice = task?.projectView?.placeholderVoice || task?.voice === "placeholder";
    return `
      <section class="wz-sec">
        <h3 class="wz-h">这一版改了什么</h3>
        ${note ? userText(note, "p", "wz-note") : `<p class="wz-note">没有记下说明。</p>`}
        ${voice ? `<p class="warn-note">现在用的是电脑合成的占位配音。正式发布前建议换配音：在对话里跟 Agent 说「换成 AI 配音」或把录音发给它。</p>` : ""}
        ${!isLatest ? `<p class="warn-note">你在看旧版本。要验收请切到最新一版。</p>` : ""}
      </section>`;
  }

  function notesHtml() {
    const active = fb().filter((f) => isDraft(f) || ["open", "reopened", "in_progress", "fixed"].includes(f.status))
      .sort((a, b) => Number(a.timeSec) - Number(b.timeSec));
    const doneN = fb().length - active.length;
    return `
      <h3 class="wz-h">我的意见 <small>${active.length ? `${active.length} 条` : "还没有"}</small></h3>
      <form class="wz-compose" id="wz-compose" hidden>
        <p class="wz-where" id="wz-where"></p>
        <label class="sr-only" for="wz-text">要怎么改</label>
        <textarea id="wz-text" rows="3" aria-describedby="wz-where wz-err" placeholder="说一句要怎么改，例如：这里的数字太小，手机上看不清" required></textarea>
        <label class="wz-scope"><input type="checkbox" id="wz-scope"> 以后同类视频也这样做</label>
        <p class="form-err" id="wz-err" role="alert" hidden></p>
        <div class="form-foot"><button class="btn btn-ghost btn-sm" type="button" id="wz-cancel">取消</button>
          <button class="btn btn-primary btn-sm" type="submit">记下</button></div>
      </form>
      ${active.map((f) => {
        const [st, tone] = fbState(f);
        const mine = f.author !== "agent";
        return `<div class="wz-fb">
          <div class="wz-fb-top"><button class="wz-tc" type="button" data-seek="${Number(f.timeSec)}">${clock(f.timeSec)}</button>
            ${chip(st, tone)}</div>
          ${mine ? "" : `<span class="wz-src">Agent 自查发现</span>`}${userText(f.comment, "p", "wz-fb-text")}
          ${isDraft(f) ? `<button class="wz-link" type="button" data-del="${escapeHtml(f.id)}">删掉这条</button>` : ""}
        </div>`;
      }).join("") || `<p class="wz-empty" id="wz-empty">暂停视频，点画面上想改的地方。</p>`}
      ${doneN ? `<p class="wz-muted">另有 ${doneN} 条已处理完。</p>` : ""}`;
  }

  function qcHtml() {
    const q = detail.qc;
    if (!q) return `<h3 class="wz-h">自动检查</h3><p class="wz-muted">还没有检查记录。</p>`;
    const onLatest = curExp() === latest();
    const blockers = [...(q.stale || []), ...(q.missing || [])].map((b) => ({ text: blockerSentence(b), raw: b.text }))
      .concat((q.items || []).filter((it) => it.state === "fail").map((it) => ({ text: qcSentence(it)[0], raw: it.title })));
    const review = (q.items || []).filter((it) => it.state === "needs-review");
    const open = review.filter((it) => !it.acked);
    return `
      <h3 class="wz-h">自动检查 <small>${blockers.length ? "有问题要先处理" : (open.length ? `${open.length} 处请你判断` : "没有问题")}</small></h3>
      ${!onLatest ? `<p class="wz-muted">自动检查针对最新一版。</p>` : ""}
      ${blockers.length ? `<div class="stuck-note">这一版还不能验收：${blockers.map((b) => `<span title="${escapeHtml(b.raw || "")}">${escapeHtml(b.text)}</span>`).join("；")}
        <button class="btn btn-sm" type="button" id="wz-recheck">重新检查</button></div>` : ""}
      ${review.filter((it) => it.acked || it === open[0]).map((it) => {
        const [q1, why] = qcSentence(it);
        const j = (it.jumps || [])[0];
        return `<div class="wz-qc ${it.acked ? "is-ok" : ""}">
          <b>${escapeHtml(q1)}${j ? ` <button class="wz-tc" type="button" data-seek="${(Number(j.frame) + 0.25) / fps}">${clock(Number(j.frame) / fps)}</button>` : ""}</b>
          <p>${escapeHtml(why)}</p>
          ${it.acked ? `<p class="wz-muted">你标了「没问题」</p>` : (onLatest ? `<div class="wz-qc-acts">
            <button class="btn btn-sm" type="button" data-ack="${escapeHtml(it.key)}">没问题</button>
            <button class="btn btn-sm" type="button" data-qcfix="${escapeHtml(it.key)}">请 Agent 改</button></div>` : "")}
        </div>`;
      }).join("")}
      ${open.length > 1 ? `<details class="wz-qc-more"><summary>还有 ${open.length - 1} 处：${open.slice(1).map((it) => escapeHtml(qcSentence(it)[0])).join("；")}</summary>
        ${open.slice(1).map((it) => {
          const [q1, why] = qcSentence(it);
          const j = (it.jumps || [])[0];
          return `<div class="wz-qc"><b>${escapeHtml(q1)}${j ? ` <button class="wz-tc" type="button" data-seek="${(Number(j.frame) + 0.25) / fps}">${clock(Number(j.frame) / fps)}</button>` : ""}</b>
            <p>${escapeHtml(why)}</p>${onLatest ? `<div class="wz-qc-acts">
            <button class="btn btn-sm" type="button" data-ack="${escapeHtml(it.key)}">没问题</button>
            <button class="btn btn-sm" type="button" data-qcfix="${escapeHtml(it.key)}">请 Agent 改</button></div>` : ""}</div>`;
        }).join("")}</details>` : ""}
      ${!blockers.length && !review.length ? `<p class="wz-muted">画面、声音、时长都检查过了。</p>` : ""}`;
  }

  function decideHtml() {
    const approved = proj.status === "approved";
    let main;
    let sub = "";
    if (approved) {
      main = `<button class="btn btn-lg btn-block" type="button" id="wz-dl">已验收 · 下载文件</button>`;
      sub = `验收的是${escapeHtml(ver(proj.approval?.version || latest()?.version))}`;
    } else if (drafts().length) {
      main = `<button class="btn btn-crimson btn-lg btn-block" type="button" id="wz-send">把 ${drafts().length} 条意见交给 Agent 改</button>`;
      sub = "还想再加意见可以继续点画面";
    } else if (sent().length) {
      main = `<button class="btn btn-lg btn-block" type="button" disabled>Agent 修改中…</button>`;
      sub = "改好后会回到「待我处理」，到时只看改了的地方";
    } else if (fixed().length) {
      main = `<button class="btn btn-primary btn-lg btn-block" type="button" id="wz-to-confirm">看改动（${fixed().length} 处）</button>`;
    } else if (task && ["rejected", "queued", "in_progress"].includes(task.status)) {
      main = `<button class="btn btn-lg btn-block" type="button" disabled>${task.status === "rejected" ? "Agent 重做中…" : "Agent 还在做…"}</button>`;
      sub = "做好后会回到「待我处理」";
    } else if (curExp() !== latest()) {
      main = `<button class="btn btn-lg btn-block" type="button" id="wz-to-latest">切到最新版再验收</button>`;
    } else {
      main = `<button class="btn btn-primary btn-lg btn-block" type="button" id="wz-accept">满意，验收${escapeHtml(ver(latest().version))}</button>`;
      sub = "不满意？暂停视频，点画面上要改的地方写一句";
    }
    const canReject = task?.status === "delivered";
    return `${main}${sub ? `<p class="wz-sub">${sub}</p>` : ""}
      <details class="wz-more"><summary>更多</summary><div class="more-pop">
        ${canReject ? `<button type="button" id="wz-reject">整片不行，退回重做</button>` : ""}
        <button type="button" id="wz-handoff">复制完整修订指令</button>
      </div></details>`;
  }

  function refreshSide() {
    const n = el.querySelector("#wz-notes");
    if (n) n.innerHTML = notesHtml();
    const q = el.querySelector("#wz-qc");
    if (q) q.innerHTML = qcHtml();
    const d = el.querySelector("#wz-decide");
    if (d) d.innerHTML = decideHtml();
    bindSide();
  }

  // ---------------------------------------------------------------- 播放与点位
  function bindMain() {
    el.querySelector("#wz-back").addEventListener("click", () => ctx.navigate(backRoute));
    el.querySelectorAll("[data-ver]").forEach((b) => b.addEventListener("click", () => {
      curVer = b.dataset.ver;
      point = null;
      draw();
    }));
    el.querySelector("#wz-ver")?.addEventListener("change", (e) => {
      curVer = e.target.value;
      point = null;
      draw();
    });
    const v = el.querySelector("#wz-video");
    const play = el.querySelector("#wz-play");
    const scrub = el.querySelector("#wz-scrub");
    const time = el.querySelector("#wz-time");
    const layer = el.querySelector("#wz-layer");
    const sync = () => {
      time.textContent = `${clock(v.currentTime)} / ${clock(v.duration || 0)}`;
      if (v.duration) scrub.value = String((v.currentTime / v.duration) * 1000);
      play.textContent = v.paused ? "播放" : "暂停";
    };
    v.addEventListener("timeupdate", sync);
    v.addEventListener("loadedmetadata", sync);
    v.addEventListener("play", () => { clearPin(); sync(); });
    v.addEventListener("pause", sync);
    play.addEventListener("click", () => (v.paused ? v.play().catch(() => {}) : v.pause()));
    scrub.addEventListener("input", () => { if (v.duration) v.currentTime = (Number(scrub.value) / 1000) * v.duration; });
    layer.addEventListener("pointerdown", (e) => {
      // 不阻止的话，紧随其后的 mousedown 会把焦点从意见输入框挪回页面
      e.preventDefault();
      if (!v.paused) {
        v.pause();
        return;
      }
      const r = layer.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      if (x < 0 || x > 1 || y < 0 || y > 1) return;
      point = { x: Number(x.toFixed(4)), y: Number(y.toFixed(4)) };
      pendingSec = v.currentTime;
      layer.innerHTML = `<span class="wz-pin" style="left:${x * 100}%;top:${y * 100}%"></span>`;
      openCompose();
    });
    el.querySelector("#wz-note-here").addEventListener("click", () => {
      v.pause();
      clearPin();
      pendingSec = v.currentTime;
      openCompose();
    });
    el.querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", () => {
      v.pause();
      v.currentTime = Math.max(0, v.currentTime + Number(b.dataset.step) / fps);
    }));
    el.querySelectorAll("[data-rate]").forEach((b) => b.addEventListener("click", () => {
      v.playbackRate = Number(b.dataset.rate);
      ctx.toast(v.playbackRate === 1 ? "正常速度" : "慢放 0.5 倍");
    }));
    el.querySelector("#wz-safe").addEventListener("click", (e) => {
      safeOn = !safeOn;
      el.querySelector("#wz-safe-host").innerHTML = safeOn ? safeZoneSvg(W, H) : "";
      e.currentTarget.textContent = safeOn ? "隐藏平台遮挡区" : "显示平台遮挡区";
    });
    el.querySelector("#wz-cover").addEventListener("click", async () => {
      v.pause();
      const frame = Math.round(v.currentTime * fps);
      try {
        await api.setCover(pid, { version: curExp().version, frame });
        ctx.toast(`已把 ${clock(v.currentTime)} 这一帧设为封面`);
      } catch (err) {
        ctx.toast(err.message || "设置封面失败", true);
      }
    });
    el.querySelector("#wz-desk").addEventListener("click", () => {
      ctx.state.storyboardIntent = { pid, sec: v.currentTime };
      ctx.state.sbMode = { ...(ctx.state.sbMode || {}), [pid]: "desk" };
      ctx.navigate("storyboard", pid);
    });
    el.querySelector("#wz-full").addEventListener("click", () => ctx.navigate("review", pid));
    el.querySelector("#wz-cmp")?.addEventListener("click", openCompare);
    // 空格播放 / 暂停：全局只挂一个监听，离开看片页自动失效
    if (document._wzKey) document.removeEventListener("keydown", document._wzKey);
    document._wzKey = onKey;
    document.addEventListener("keydown", onKey);
    bindSide();
  }

  function onKey(e) {
    if (e.target.closest?.("textarea, input, select, button, summary") || !document.getElementById("modal-backdrop").hidden) return;
    const v = el.querySelector("#wz-video");
    if (!v || !document.body.contains(v)) return;
    if (e.code === "Space") {
      e.preventDefault();
      if (v.paused) v.play().catch(() => {});
      else v.pause();
    }
  }

  function clearPin() {
    point = null;
    const layer = el.querySelector("#wz-layer");
    if (layer) layer.innerHTML = "";
  }

  function openCompose() {
    const f = el.querySelector("#wz-compose");
    if (!f) return;
    f.hidden = false;
    el.querySelector("#wz-empty")?.setAttribute("hidden", "");
    el.querySelector("#wz-where").textContent = `位置：${clock(pendingSec)}${point ? "，画面上红点处" : ""}。会自动带上这一帧截图和这时的口播。`;
    el.querySelector("#wz-text").focus();
  }

  // ---------------------------------------------------------------- 右栏交互
  function bindSide() {
    const v = el.querySelector("#wz-video");
    el.querySelectorAll("[data-seek]").forEach((b) => b.addEventListener("click", () => {
      if (!v) return;
      v.pause();
      v.currentTime = Number(b.dataset.seek);
    }));
    el.querySelector("#wz-cancel")?.addEventListener("click", () => {
      el.querySelector("#wz-compose").hidden = true;
      clearPin();
    });
    el.querySelector("#wz-compose")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const text = el.querySelector("#wz-text").value.trim();
      if (!text) return;
      try {
        const out = await api.addFeedback(pid, {
          timeSec: pendingSec, fps, frame: Math.round(pendingSec * fps), comment: text,
          exportVersion: curExp().version, draft: true,
          attribution: el.querySelector("#wz-scope").checked ? "style-spec" : "local-project",
          ...(point ? { point } : {}),
        });
        detail.feedback = out.items;
        clearPin();
        refreshSide();
        ctx.toast("记下了。可以继续提，最后一起交给 Agent");
      } catch (err) {
        const box = el.querySelector("#wz-err");
        if (box) {
          box.textContent = `没记下：${err.message || "请再试一次"}`;
          box.hidden = false;
          el.querySelector("#wz-text")?.setAttribute("aria-invalid", "true");
        }
      }
    });
    el.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => {
      const f = fb().find((x) => x.id === b.dataset.del);
      ctx.openModal("删掉这条意见？", `
        <div class="form-stack"><p class="say-lead">删掉后不能恢复：</p>${userText(f?.comment || "", "p", "wz-note")}
          <div class="form-foot"><button class="btn btn-ghost" type="button" id="del-no">留着</button>
            <button class="btn btn-crimson" type="button" id="del-yes">删掉</button></div></div>`);
      document.getElementById("del-no").addEventListener("click", () => ctx.closeModal());
      document.getElementById("del-yes").addEventListener("click", () => removeDraft(b.dataset.del));
    }));
    async function removeDraft(id) {
      ctx.closeModal();
      try {
        const out = await api.deleteFeedback(pid, id);
        detail.feedback = out.items || (await api.listFeedback(pid)).items || [];
        refreshSide();
      } catch (err) {
        ctx.toast(err.message || "删除失败", true);
      }
    }
    el.querySelectorAll("[data-ack]").forEach((b) => b.addEventListener("click", async () => {
      try {
        detail.qc = await api.qcAck(pid, latest().version, b.dataset.ack);
        refreshSide();
      } catch (err) {
        ctx.toast(err.message || "没记下", true);
      }
    }));
    el.querySelectorAll("[data-qcfix]").forEach((b) => b.addEventListener("click", async () => {
      const it = (detail.qc?.items || []).find((x) => x.key === b.dataset.qcfix);
      const j = (it?.jumps || [])[0];
      const sec = j ? Number(j.frame) / fps : 0;
      try {
        const out = await api.addFeedback(pid, {
          timeSec: sec, fps, frame: Math.round(sec * fps), exportVersion: latest().version, draft: true,
          comment: `自动检查发现：${qcSentence(it)[0]}，请处理`,
        });
        detail.feedback = out.items;
        refreshSide();
        ctx.toast("已转成一条意见");
      } catch (err) {
        ctx.toast(err.message || "没记下", true);
      }
    }));
    el.querySelector("#wz-recheck")?.addEventListener("click", () => ctx.jobs.trigger("check", pid));
    el.querySelector("#wz-send")?.addEventListener("click", sendToAgent);
    el.querySelector("#wz-accept")?.addEventListener("click", openAccept);
    el.querySelector("#wz-dl")?.addEventListener("click", openDownloads);
    el.querySelector("#wz-to-latest")?.addEventListener("click", () => { curVer = latest().version; draw(); });
    el.querySelector("#wz-to-confirm")?.addEventListener("click", () => {
      params.mode = "confirm";
      confirmIdx = 0;
      ctx.state.params = { ...params };
      draw();
    });
    el.querySelector("#wz-reject")?.addEventListener("click", openReject);
    el.querySelector("#wz-handoff")?.addEventListener("click", async () => {
      try {
        const h = await api.getHandoff(pid);
        await navigator.clipboard.writeText(h.text);
        ctx.toast("已复制完整修订指令");
      } catch (err) {
        ctx.toast(err.message || "复制失败", true);
      }
    });
  }

  async function sendToAgent() {
    const list = drafts();
    try {
      for (const f of list) {
        await api.updateFeedback(pid, f.id, { submit: true });
      }
      await reload();
      refreshSide();
      ctx.refreshBadge();
      sayToAgent(ctx, {
        title: `${list.length} 条意见已交出`,
        lead: "工作台不会自己叫醒 Agent。到 Claude 对话里发下面这句话，它就会开始改：",
        line: `改一下《${title}》的意见（${pid}）`,
        after: "改好后，这个视频会回到「待我处理」，到时只需要看改过的地方。",
      });
    } catch (err) {
      ctx.toast(err.message || "提交失败", true);
    }
  }

  // ---------------------------------------------------------------- 并排对比
  function openCompare() {
    const list = exps();
    const b = curExp();
    const i = list.indexOf(b);
    const a = list[i - 1] || list[list.length - 2];
    if (!a) return;
    ctx.openModal(`${ver(a.version)}和${ver(b.version)}并排看`, `
      <div class="cmp2" style="--ar:${W} / ${H}">
        <figure><figcaption>${escapeHtml(ver(a.version))}</figcaption><video id="cmp-a" src="${escapeHtml(a.url)}" muted playsinline preload="metadata"></video></figure>
        <figure><figcaption>${escapeHtml(ver(b.version))}</figcaption><video id="cmp-b" src="${escapeHtml(b.url)}" playsinline preload="metadata"></video></figure>
      </div>
      ${b.changes ? `<p class="wz-note">这一版改了：${userText(b.changes)}</p>` : ""}
      <div class="form-foot"><button class="btn" type="button" id="cmp-play">两边一起播放</button>
        <button class="btn btn-primary" type="button" id="cmp-close">关闭</button></div>`);
    document.querySelector(".modal-dialog")?.classList.add("modal-wide");
    const A = document.getElementById("cmp-a");
    const B = document.getElementById("cmp-b");
    document.getElementById("cmp-play").addEventListener("click", (e) => {
      if (B.paused) {
        A.currentTime = B.currentTime;
        A.play().catch(() => {});
        B.play().catch(() => {});
        e.currentTarget.textContent = "暂停";
      } else {
        A.pause();
        B.pause();
        e.currentTarget.textContent = "两边一起播放";
      }
    });
    document.getElementById("cmp-close").addEventListener("click", () => ctx.closeModal());
  }

  // ---------------------------------------------------------------- 确认修改
  function drawConfirm() {
    const items = fixed();
    confirmIdx = Math.min(confirmIdx, items.length - 1);
    const f = items[confirmIdx];
    const to = exps().find((e) => e.version === f.fixedIn) || latest();
    // 退回过的意见：「改之前」是你上次退回的那一版，并带上你退回时补的那句话
    const hist = f.history || [];
    const lastReopen = hist.map((h) => h.to).lastIndexOf("reopened");
    const again = lastReopen >= 0 ? String(hist[lastReopen].note || "") : "";
    const rejectedVer = lastReopen > 0
      ? [...hist.slice(0, lastReopen)].reverse().find((h) => h.to === "fixed" && h.version)?.version : null;
    const fromVer = rejectedVer && rejectedVer !== to.version ? rejectedVer
      : f.exportVersion && f.exportVersion !== to.version ? f.exportVersion
        : (exps()[exps().indexOf(to) - 1] || {}).version;
    const from = exps().find((e) => e.version === fromVer) || null;
    const t = Number(f.timeSec) || 0;
    const how = [...(f.history || [])].reverse().find((h) => h.to === "fixed" && h.note)?.note || "";
    const mine = f.author !== "agent";
    el.innerHTML = `
      <div class="page-wide">
        ${headHtml()}
        <p class="page-lede">Agent 改了 ${items.length} 处${items.length > 1 ? `，这是第 ${confirmIdx + 1} / ${items.length} 处` : ""}。左右两边停在同一时刻（${clock(t)}），可以一起播放。</p>
        <div class="cmp2" style="--ar:${W} / ${H}">
          <figure><figcaption>改之前${from ? ` · ${escapeHtml(ver(from.version))}` : ""}</figcaption>
            ${from ? `<video id="cf-a" src="${escapeHtml(from.url)}#t=${t}" muted playsinline preload="auto"></video>` : `<div class="thumb-empty">没有旧版本可对比</div>`}</figure>
          <figure><figcaption>改之后 · ${escapeHtml(ver(to.version))}</figcaption>
            <video id="cf-b" src="${escapeHtml(to.url)}#t=${t}" playsinline preload="auto"></video></figure>
        </div>
        <div class="wz-tool-row">
          <button class="btn btn-sm" type="button" id="cf-play">两边一起播放（从改动前 1.5 秒）</button>
          <button class="btn btn-sm" type="button" id="cf-reset">回到改动处</button>
        </div>
        <div class="cf-card">
          <div>
            <p class="cf-ask">${mine ? "你说的" : "问题（Agent 自查发现）"}：${userText(f.comment)}</p>
            ${again ? `<p class="cf-ask cf-again">你退回时补了一句：${userText(again)}</p>` : ""}
            ${how ? `<p class="cf-how">Agent 怎么改的：${userText(how)}</p>` : ""}
          </div>
          <div class="cf-acts">
            <button class="btn" type="button" id="cf-no">还不行，再说一句</button>
            <button class="btn btn-primary btn-lg" type="button" id="cf-ok">改好了</button>
          </div>
        </div>
      </div>`;
    el.querySelector("#wz-back").addEventListener("click", () => ctx.navigate(backRoute));
    el.querySelectorAll("[data-ver]").forEach((b) => b.addEventListener("click", () => {
      curVer = b.dataset.ver;
      params.mode = "";
      draw();
    }));
    el.querySelector("#wz-ver")?.addEventListener("change", (e) => {
      curVer = e.target.value;
      params.mode = "";
      draw();
    });
    const vids = () => [el.querySelector("#cf-a"), el.querySelector("#cf-b")].filter(Boolean);
    el.querySelector("#cf-play").addEventListener("click", () => vids().forEach((v) => {
      v.currentTime = Math.max(0, t - 1.5);
      v.play().catch(() => {});
    }));
    el.querySelector("#cf-reset").addEventListener("click", () => vids().forEach((v) => {
      v.pause();
      v.currentTime = t;
    }));
    const after = async (msg) => {
      await reload();
      ctx.refreshBadge();
      if (!fixed().length) {
        // 都确认完：回到普通看片（地址栏去掉 mode=confirm）；这一轮有退回的，这时才请你发给 Agent
        ctx.navigate("watch", pid, true, params.from ? { from: params.from } : {});
        if (rejectedInRound) {
          const n = rejectedInRound;
          rejectedInRound = 0;
          sayToAgent(ctx, {
            title: `看完了，${n} 处退回`, lead: "到 Claude 对话里发这句话，Agent 会接着改：",
            line: `改一下《${title}》的意见（${pid}）`,
            after: "改好后，这个视频会回到「待我处理」。",
          });
        } else {
          ctx.toast(msg);
        }
        return;
      }
      ctx.toast(msg);
      draw();
    };
    el.querySelector("#cf-ok").addEventListener("click", async () => {
      try {
        await api.updateFeedback(pid, f.id, { status: "verified" });
        await after(fixed().length > 1 ? "已确认，下一处" : "都确认完了，可以验收这一版");
      } catch (err) {
        ctx.toast(err.message || "操作失败", true);
      }
    });
    el.querySelector("#cf-no").addEventListener("click", () => {
      ctx.openModal("哪里还不行？", `
        <form id="cf-form" class="form-stack">
          <p class="say-lead">说一句就行，会和改之后的画面一起退回给 Agent。</p>
          <label class="sr-only" for="cf-why">哪里还不行</label>
          <textarea class="input" id="cf-why" rows="3" required placeholder="例如：还是有点偏橙，再红一点"></textarea>
          <div class="form-foot"><button class="btn btn-ghost" type="button" id="cf-cancel">取消</button>
            <button class="btn btn-primary" type="submit">退回给 Agent</button></div>
        </form>`);
      document.getElementById("cf-cancel").addEventListener("click", () => ctx.closeModal());
      document.getElementById("cf-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const note = document.getElementById("cf-why").value.trim();
        if (!note) return;
        try {
          await api.updateFeedback(pid, f.id, { status: "reopened", note });
          ctx.closeModal();
          rejectedInRound += 1;
          await after(`记下了。还有 ${fixed().length - 1} 处，看完再一起发给 Agent`);
        } catch (err) {
          ctx.toast(err.message || "退回失败", true);
        }
      });
    });
  }

  // ---------------------------------------------------------------- 验收与下载
  function openAccept() {
    const q = detail.qc || { items: [], stale: [], missing: [], needsReview: [] };
    const target = latest();
    const blockers = [...(q.stale || []), ...(q.missing || [])].map((b) => ({ text: blockerSentence(b), raw: b.text }))
      .concat((q.items || []).filter((it) => it.state === "fail").map((it) => ({ text: qcSentence(it)[0], raw: it.title })));
    const unacked = (q.items || []).filter((it) => it.state === "needs-review" && !it.acked);
    const voice = task?.projectView?.placeholderVoice || task?.voice === "placeholder";
    ctx.openModal(`验收${ver(target.version)}`, `
      <form id="ac-form" class="form-stack">
        <p class="say-lead">${userText(title)} · ${escapeHtml(aspectName(W, H))}</p>
        ${blockers.length ? `<div class="stuck-note">这一版还不能验收：${blockers.map((b) => `<span title="${escapeHtml(b.raw || "")}">${escapeHtml(b.text)}</span>`).join("；")}。请让 Agent 先处理。</div>` : ""}
        ${unacked.length ? `<div class="warn-note">还有 ${unacked.length} 处自动检查你没看：${unacked.map((it) => escapeHtml(qcSentence(it)[0])).join("；")}。勾选下面的框就算你看过了。</div>` : ""}
        ${voice ? `<div class="warn-note">现在是电脑合成的占位配音。可以先验收画面，配音换好后再出一版。</div>` : ""}
        <label class="check-row"><input type="checkbox" id="ac-ok" ${blockers.length ? "disabled" : ""}> 我从头到尾看完了，这一版可以用</label>
        <p class="wz-muted" id="ac-why">${blockers.length ? "有问题没处理，暂时不能验收。" : "勾选上面这一项后才能验收。"}</p>
        <details><summary>写一句备注（可不填）</summary><input class="input" id="ac-note" maxlength="200" placeholder="例如：画面可以，配音之后换"></details>
        <p class="form-err" id="ac-err" role="alert" hidden></p>
        <div class="form-foot"><button class="btn btn-ghost" type="button" id="ac-cancel">再看看</button>
          <button class="btn btn-primary" type="submit" id="ac-submit" disabled aria-describedby="ac-why ac-err">验收</button></div>
      </form>`);
    const box = document.getElementById("ac-ok");
    const submit = document.getElementById("ac-submit");
    box.addEventListener("change", () => {
      submit.disabled = !box.checked;
      document.getElementById("ac-why").hidden = box.checked;
    });
    document.getElementById("ac-cancel").addEventListener("click", () => ctx.closeModal());
    document.getElementById("ac-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!box.checked) return;
      submit.disabled = true;
      try {
        const out = await api.approveProject(pid, {
          approvedBy: "user", note: (document.getElementById("ac-note").value || "").trim(),
          version: target.version, acknowledged: q.needsReview || [],
        });
        if (out.detail) detail = out.detail;
        else await reload();
        Object.assign(proj, detail.project || {});
        ctx.closeModal();
        ctx.refreshBadge();
        draw();
        openDownloads();
      } catch (err) {
        submit.disabled = false;
        const box = document.getElementById("ac-err");
        box.textContent = `验收没成功：${err.message || "请再试一次"}`;
        box.hidden = false;
      }
    });
  }

  function openDownloads() {
    const v = proj.approval?.version || latest()?.version;
    const e = exps().find((x) => x.version === v) || latest();
    const cover = detail.cover && detail.cover.version === e.version ? detail.cover : null;
    const variants = e.variants || [];
    const alpha = variants.find((x) => x.kind === "alpha");
    const html = variants.find((x) => x.kind === "html");
    const vertical = H > W;
    const zips = detail.deliverables || [];
    const zip = zips.find((z) => !z.draft && z.version === e.version) || null;
    // 字幕文件在「全部打包」时生成（只有口播视频有）
    const speech = (proj.timingDriver || "speech") === "speech";
    const subRow = zip?.srtUrl
      ? `<li><div><b>字幕文件</b><span>上传到平台当字幕轨；画面里已经有字幕时可以不传</span></div>
          <a class="btn btn-sm" href="${escapeHtml(zip.srtUrl)}" download>下载</a></li>`
      : `<li class="is-off"><div><b>字幕文件</b><span>${!speech ? "这个视频没有口播，不需要字幕"
        : zip ? "这一版做不出单独的字幕文件" : "点下面的「全部打包」时一起生成"}</span></div></li>`;
    const htmlWhy = proj.inferred ? "早期手工项目做不了" : (["html-director", "hyperframes"].includes(proj.engine) ? "" : "这类视频做不了网页版");
    ctx.openModal("下载文件", `
      <div class="dl">
        <p class="say-lead">${userText(title)} · ${escapeHtml(ver(e.version))}</p>
        <ul class="dl-list">
          <li><div><b>视频</b><span>${vertical ? "竖屏，适合视频号、抖音、小红书" : "横屏，适合 B 站、网页、发布会"}</span></div>
            <a class="btn btn-primary btn-sm" href="${escapeHtml(e.url)}" download="${escapeHtml(title)}-${escapeHtml(ver(e.version))}.mp4">下载</a></li>
          ${subRow}
          <li class="${cover ? "" : "is-off"}"><div><b>封面图</b><span>${cover ? `${clock(Number(cover.frame) / fps)} 那一帧` : "还没设封面：看片时在「更多看片工具」里设"}</span></div>
            ${cover ? `<a class="btn btn-sm" href="${escapeHtml(cover.url)}" download>下载</a>` : ""}</li>
          <li><div><b>全部打包</b><span>视频、字幕、封面、可编辑工程和检查报告，一个压缩包</span></div>
            ${zip?.zipUrl ? `<a class="btn btn-sm" href="${escapeHtml(zip.zipUrl)}" download="${escapeHtml(zip.zipName || "")}">下载</a>`
              : `<button class="btn btn-sm" type="button" id="dl-zip" ${proj.status === "approved" ? "" : "disabled"}>打包</button>`}</li>
        </ul>
        <details class="dl-more"><summary>其他格式</summary>
          <ul class="dl-list">
            <li class="${alpha ? "" : "is-off"}"><div><b>透明底视频</b><span>${alpha ? "叠在别的视频上用（剪辑软件）" : "这个视频没有做透明底"}</span></div>
              ${alpha ? `<a class="btn btn-sm" href="${escapeHtml(alpha.url)}" download>下载</a>` : ""}</li>
            <li class="${html || !htmlWhy ? "" : "is-off"}"><div><b>网页版</b><span>${html ? "一个文件，双击用浏览器打开就能播放" : (htmlWhy || "一个文件，双击用浏览器打开就能播放")}</span></div>
              ${html ? `<a class="btn btn-sm" href="${escapeHtml(html.url)}" download>下载</a>` : (htmlWhy ? "" : `<button class="btn btn-sm" type="button" id="dl-html">生成</button>`)}</li>
          </ul>
        </details>
        <div class="form-foot"><button class="btn" type="button" id="dl-done">完成</button></div>
      </div>`);
    document.getElementById("dl-done").addEventListener("click", () => ctx.closeModal());
    document.getElementById("dl-html")?.addEventListener("click", () => {
      ctx.jobs.trigger("html_package", pid, { version: e.version });
      ctx.closeModal();
    });
    document.getElementById("dl-zip")?.addEventListener("click", async (ev) => {
      ev.currentTarget.disabled = true;
      ev.currentTarget.textContent = "正在打包…";
      try {
        const out = await api.deliverProject(pid, { allowDraft: false });
        if (out.detail) detail = out.detail;
        else if (out.deliverables) detail.deliverables = out.deliverables;
        openDownloads();
      } catch (err) {
        ctx.toast(err.message || "打包失败", true);
        ev.currentTarget.disabled = false;
        ev.currentTarget.textContent = "打包";
      }
    });
  }

  function openReject() {
    ctx.openModal("整片退回重做", `
      <form id="rj-form" class="form-stack">
        <p class="say-lead">写清楚为什么不行，Agent 会按这个重做。</p>
        <label class="sr-only" for="rj-why">原因</label>
        <textarea class="input" id="rj-why" rows="3" required placeholder="例如：整体节奏太慢，前 5 秒抓不住人"></textarea>
        <div class="form-foot"><button class="btn btn-ghost" type="button" id="rj-cancel">取消</button>
          <button class="btn btn-crimson" type="submit">退回重做</button></div>
      </form>`);
    document.getElementById("rj-cancel").addEventListener("click", () => ctx.closeModal());
    document.getElementById("rj-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const note = document.getElementById("rj-why").value.trim();
      if (!note) return;
      try {
        await api.reviewTask(task.id, { to: "rejected", note });
        task.status = "rejected";
        ctx.closeModal();
        draw();
        sayToAgent(ctx, {
          title: "已退回", lead: "到 Claude 对话里发这句话，Agent 会重做：", line: `重做任务 ${task.id}（《${title}》）：${note}`,
        });
        ctx.refreshBadge();
      } catch (err) {
        ctx.toast(err.message || "退回失败", true);
      }
    });
  }

  draw();
  if (params.mode === "confirm" && !fixed().length) ctx.toast("没有等你确认的修改了");
}
