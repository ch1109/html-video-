/**
 * 底部受控任务控制台抽屉 + 实时轮询器。
 */
import { api, escapeHtml } from "./api.js";
import { etaText, jobName } from "./words.js";

export function createJobController(ctx) {
  const drawer = document.getElementById("job-drawer");
  const toggleBar = document.getElementById("job-drawer-toggle");
  const bodyEl = document.getElementById("job-drawer-body");
  const chevron = document.getElementById("job-drawer-chevron");
  const dot = document.getElementById("job-bar-dot");
  const summary = document.getElementById("job-bar-summary");
  const listCol = document.getElementById("job-list-col");
  const logOut = document.getElementById("job-log-output");
  const pill = document.getElementById("job-pill");

  // 桌面端内嵌侧栏底部的后台任务槽：点击展开/收起底部任务控制台抽屉
  pill.addEventListener("click", () => {
    setOpen(!isOpen);
  });

  let isOpen = false;
  let jobs = [];
  let selectedJobId = null;
  let pollTimer = null;

  function setOpen(next) {
    isOpen = Boolean(next);
    bodyEl.hidden = !isOpen;
    document.body.classList.toggle("show-jobs", isOpen);
    chevron.textContent = isOpen ? "收起 ▼" : "展开 ▲";
    pill.setAttribute("aria-expanded", String(isOpen));
  }

  toggleBar.addEventListener("click", () => {
    setOpen(!isOpen);
  });

  function statusDotClass(status) {
    if (status === "done") return "dot-pass";
    if (status === "failed" || status === "needs-attention") return "dot-fail";
    if (status === "running") return "dot-warn is-pulsing";
    if (status === "done-with-warnings") return "dot-warn";
    return "";
  }

  const STATUS_LABEL = {
    running: "运行中", done: "完成", "done-with-warnings": "完成·有提醒", "needs-attention": "需留意",
    failed: "失败", cancelled: "已取消", interrupted: "已中断",
  };

  // 用语表里还没收录的任务名（高级功能里才会触发）
  const MORE_JOB_NAMES = {
    director_trials: "导演选稿", repair_preview: "转场试修", export_animatic: "导出分镜预演", reframe: "适配画幅", preview: "截预览画面", tts_preview: "生成占位音", tts_local: "AI 配音", voice_prepare: "整理配音",
    align_audio: "对齐口播", audio_mix: "混音", compare_variants: "对比两种做法", draft_scene_preview: "单镜草稿",
    toolbox_run: "工具箱处理",
  };
  function jobLabel(j) {
    const name = jobName(j.action);
    return name === "后台处理" ? (MORE_JOB_NAMES[j.action] || name) : name;
  }

  // 失败原因（后端从日志里的工具结果提取 failure.code / message）→ 一句大白话；原文放在日志里
  const FAIL_PLAIN = {
    STATE_BACKWARD: "这一版已经出片，不能单独重跑这一步；要改就点「生成视频」，会自动补齐前面的步骤",
    STATE_NOT_CHECKED: "还没通过自动检查，先点「自动检查」",
    PROJECT_APPROVED: "已验收的视频不能再改，先在「作品管理」里复制一份再改",
    NOT_PLANNED: "还没排好时间，先点「重新排时间」或让 Agent 做首版",
    CUE_ANCHOR_DRIFT: "分镜里的时间点和口播对不上，需要重新对齐口播或调整分镜",
    PROJECT_READONLY: "这个视频是只读的（已归档或不是工作台建的），不能在这里改",
    ARTIFACT_MISSING: "缺少需要的文件",
    REVISE_SCENE_REQUIRED: "没说明要改哪一幕",
    PARAM_PLACEHOLDER: "有几幕的模板参数还标着「〔待填〕」：在分镜精修 ›「脚本与结构」里填好再生成",
    STORYBOARD_EXISTS: "已经有分镜了：要重新分幕请勾选「覆盖现有分镜」，否则取消「按脚本重新分幕」",
    NO_VOICE: "还没有配音：导入配音，或勾选「没有配音就先配占位音」",
  };
  function failText(j) {
    const f = j.failure || {};
    const plain = FAIL_PLAIN[f.code] || f.message || "";
    const more = f.count > 1 ? `（另有 ${f.count - 1} 个问题，见日志）` : "";
    return plain ? `${plain}${more}` : "详情见底部「后台任务」日志";
  }
  // 本页发起的任务：结束时都提示一句结果（其余任务只有渲染、Agent 修改会提示）
  const mine = new Set();

  function projTitle(pid) {
    const p = (ctx.state.projectsCache || []).find((x) => x.projectId === pid);
    return p?.title || "";
  }

  function mins(iso) {
    const t = Date.parse(String(iso || ""));
    if (Number.isNaN(t)) return "";
    const m = Math.floor((Date.now() - t) / 60000);
    return m < 1 ? "刚开始" : `已 ${m} 分钟`;
  }

  function renderPill(running) {
    pill.hidden = false;
    if (running.length) {
      const j = running[0];
      pill.classList.remove("is-idle");
      pill.classList.add("is-running");
      const meta = etaText(j.frames?.etaSec) || mins(j.startedAt);
      pill.innerHTML = `<span class="status-dot dot-warn is-pulsing" aria-hidden="true"></span>`
        + `<span class="job-pill-label">正在${escapeHtml(jobLabel(j))}${running.length > 1 ? ` 等 ${running.length} 项` : ""}</span>`
        + (meta ? `<span class="job-pill-time mono">${escapeHtml(meta)}</span>` : "");
      pill.title = projTitle(j.projectId) || "点击查看后台任务实时日志";
      return;
    }
    pill.classList.remove("is-running");
    pill.classList.add("is-idle");
    const latest = jobs[0];
    if (latest) {
      const hhmm = String(latest.finishedAt || latest.startedAt || "").slice(11, 16);
      pill.innerHTML = `<span class="status-dot ${statusDotClass(latest.status)}" aria-hidden="true"></span>`
        + `<span class="job-pill-label">${escapeHtml(jobLabel(latest))}${escapeHtml(latest.status === "done" ? "已完成" : ` · ${STATUS_LABEL[latest.status] || ""}`)}</span>`
        + (hhmm ? `<span class="job-pill-time mono">${escapeHtml(hhmm)}</span>` : "");
      pill.title = `点击展开后台任务日志（最近：${jobLabel(latest)}）`;
    } else {
      pill.innerHTML = `<span class="status-dot dot-pass" aria-hidden="true"></span>`
        + `<span class="job-pill-label">后台任务就绪</span>`;
      pill.title = "点击展开后台任务控制台";
    }
  }

  // 标签页标题提示：任务在后台结束时提醒，回到页面后恢复
  const baseTitle = document.title;
  window.addEventListener("focus", () => { document.title = baseTitle; });

  function announce(j) {
    const label = j.status === "failed"
      ? `${jobLabel(j)}没成功：${failText(j)}`
      : `${jobLabel(j)} · ${STATUS_LABEL[j.status] || j.status}`;
    const extra = j.toVersion ? `，新版本 ${j.toVersion}` : "";
    if (!document.hasFocus()) document.title = `● ${label} · ${baseTitle}`;
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      try {
        const n = new Notification(`AI Video Studio · ${label}`, { body: `${j.projectId || ""}${extra}`, tag: j.id });
        n.onclick = () => { window.focus(); n.close(); };
      } catch {
        // 某些环境不允许构造通知，忽略
      }
    }
    ctx.toast(`${label}${extra}`, j.status === "failed");
  }

  function render() {
    const running = jobs.filter((j) => j.status === "running");
    renderPill(running);
    const latest = jobs[0];
    dot.className = `status-dot ${latest ? statusDotClass(latest.status) : ""}`;
    if (running.length > 0) {
      const active = running.find((job) => job.id === selectedJobId) || running[0];
      const eta = etaText(active.frames?.etaSec);
      summary.textContent = `运行中 (${running.length}) · ${jobLabel(active)} ${projTitle(active.projectId)}${eta ? " · " + eta : ""}`;
    } else if (latest) {
      summary.textContent = `最近：${jobLabel(latest)}（${STATUS_LABEL[latest.status] || latest.status}）`;
    } else {
      summary.textContent = "就绪 · 点击展开实时日志";
    }

    if (!jobs.length) {
      listCol.innerHTML = `<div class="empty-state jb-empty">暂无运行记录</div>`;
      logOut.textContent = "暂无任务输出。";
      return;
    }

    if (!selectedJobId || !jobs.some((j) => j.id === selectedJobId)) {
      selectedJobId = jobs[0].id;
    }

    listCol.innerHTML = jobs
      .map((j) => {
        const active = j.id === selectedJobId ? "active" : "";
        return `
          <div class="job-row ${active}" data-job-id="${escapeHtml(j.id)}">
            <div class="jb-row-head">
              <span><span class="status-dot ${statusDotClass(j.status)}"></span> <strong>${escapeHtml(jobLabel(j))}</strong></span>
              ${j.status === "running"
                ? `<button class="btn btn-xs btn-ghost job-cancel" data-cancel="${escapeHtml(j.id)}">取消</button>`
                : `<span class="mono jb-meta">${escapeHtml(STATUS_LABEL[j.status] || j.status)}</span>`}
            </div>
            <div class="mono jb-meta jb-meta--sub">
              ${escapeHtml(projTitle(j.projectId) || j.projectId || "全局")} · ${escapeHtml((j.startedAt || "").slice(11, 16))}
              ${j.status === "done" && j.artifactUrl?.startsWith("/files/projects/") && ["export_animatic", "reframe", "repair_preview", "director_trials"].includes(j.action)
                ? `<a href="${escapeHtml(j.artifactUrl)}" download>下载 MP4</a>` : ""}
            </div>
          </div>`;
      })
      .join("");

    listCol.querySelectorAll(".job-row").forEach((el) => {
      el.addEventListener("click", (event) => {
        if (event.target.closest("a")) return;
        selectedJobId = el.dataset.jobId;
        render();
      });
    });
    listCol.querySelectorAll("[data-cancel]").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        btn.disabled = true;
        try {
          await api.cancelJob(btn.dataset.cancel);
          ctx.toast("已请求取消任务");
          refresh();
        } catch (err) {
          btn.disabled = false;
          ctx.toast(err.message || "取消失败", true);
        }
      });
    });

    const cur = jobs.find((j) => j.id === selectedJobId);
    const nearBottom = logOut.scrollHeight - logOut.scrollTop - logOut.clientHeight < 40;
    const why = cur?.status === "failed" ? `没成功：${failText(cur)}\n\n` : "";
    logOut.textContent = cur ? `${why}${cur.logs || "(无日志输出)"}` : "";
    if (nearBottom) logOut.scrollTop = logOut.scrollHeight;
  }

  async function refresh() {
    try {
      const res = await api.listJobs();
      const prevRunning = new Set(jobs.filter((j) => j.status === "running").map((j) => j.id));
      jobs = (res.jobs || []).filter((j) => !String(j.projectId || "").startsWith("ZZ-PYTEST-"));
      render();
      const stillRunning = jobs.some((j) => j.status === "running");
      const finished = jobs.filter((j) => prevRunning.has(j.id) && j.status !== "running");
      finished.filter((j) => j.action === "agent_revise" || j.action === "render" || mine.has(j.id)).forEach(announce);
      const finishedNow = finished.length > 0;
      if (finishedNow && typeof ctx.onJobCompleted === "function") {
        ctx.onJobCompleted();
      }
      if (stillRunning && !pollTimer) {
        pollTimer = setInterval(refresh, 1000);
      } else if (!stillRunning && pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    } catch {
      // 忽略瞬时轮询异常
    }
  }

  async function trigger(action, projectId = null, params = {}) {
    try {
      const res = await api.runJob(action, projectId, params);
      const job = res.job;
      mine.add(job.id);
      selectedJobId = job.id;
      if (ctx.state.advanced) setOpen(true);
      await refresh();
      // 秒失败（参数或状态不对）在第一次轮询前就结束了，轮询看不到「从运行到结束」，这里直接提示
      const now = jobs.find((x) => x.id === job.id);
      if (now && now.status === "failed") {
        announce(now);
        return now;
      }
      if (job.studioUrl) {
        ctx.toast(`已就绪：${job.studioUrl}`);
        window.open(job.studioUrl, "_blank", "noopener");
      } else if (job.artifactUrl && /\.(png|jpg|jpeg|webp)$/i.test(job.artifactUrl)) {
        ctx.toast(`已生成草稿预览图`);
        ctx.openModal(`单镜头草稿预览 · ${job.projectId || ""}`, `
          <div class="jb-draft-preview">
            <div class="mono u-text-xs u-ink-2">${escapeHtml(job.logs || "")}</div>
            <img src="${escapeHtml(job.artifactUrl)}?t=${Date.now()}" alt="草稿预览图" class="jb-draft-img">
          </div>
        `);
      } else if (job.artifactUrl) {
        ctx.toast(`已生成离线审核页`);
        window.open(job.artifactUrl, "_blank", "noopener");
      } else {
        ctx.toast(`已开始：${jobLabel({ action })}`);
      }
      return job;
    } catch (err) {
      ctx.toast(err.message || "任务启动失败", true);
      throw err;
    }
  }

  /** 其他接口发起的任务也按「我发起的」跟踪，完成或失败时提示。 */
  async function track(job) {
    mine.add(job.id);
    selectedJobId = job.id;
    await refresh();
    ctx.toast(`已开始：${jobLabel(job)}`);
  }

  /** 打开控制台并选中指定任务（如 Agent 修订）。 */
  async function watch(jobId) {
    selectedJobId = jobId;
    setOpen(true);
    await refresh();
  }

  return { refresh, trigger, track, setOpen, watch };
}
