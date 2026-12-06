/**
 * 底部受控任务控制台抽屉 + 实时轮询器。
 */
import { api, escapeHtml } from "./api.js";

export function createJobController(ctx) {
  const drawer = document.getElementById("job-drawer");
  const toggleBar = document.getElementById("job-drawer-toggle");
  const bodyEl = document.getElementById("job-drawer-body");
  const chevron = document.getElementById("job-drawer-chevron");
  const dot = document.getElementById("job-bar-dot");
  const summary = document.getElementById("job-bar-summary");
  const listCol = document.getElementById("job-list-col");
  const logOut = document.getElementById("job-log-output");

  let isOpen = false;
  let jobs = [];
  let selectedJobId = null;
  let pollTimer = null;

  function setOpen(next) {
    isOpen = next;
    bodyEl.hidden = !isOpen;
    chevron.textContent = isOpen ? "收起 ▼" : "展开 ▲";
  }

  toggleBar.addEventListener("click", () => setOpen(!isOpen));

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

  function jobLabel(j) {
    if (j.action === "agent_revise") return `Agent 修订 ${j.revisionId || ""}`.trim();
    return j.action;
  }

  // 标签页标题提示：任务在后台结束时提醒，回到页面后恢复
  const baseTitle = document.title;
  window.addEventListener("focus", () => { document.title = baseTitle; });

  function announce(j) {
    const label = `${jobLabel(j)} · ${STATUS_LABEL[j.status] || j.status}`;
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
    const latest = jobs[0];
    dot.className = `status-dot ${latest ? statusDotClass(latest.status) : ""}`;
    if (running.length > 0) {
      summary.textContent = `运行中 (${running.length}) · ${jobLabel(running[0])} ${running[0].projectId || ""}`;
    } else if (latest) {
      summary.textContent = `最近：${jobLabel(latest)}（${STATUS_LABEL[latest.status] || latest.status}）· 点击查看日志`;
    } else {
      summary.textContent = "就绪 · 点击展开实时日志";
    }

    if (!jobs.length) {
      listCol.innerHTML = `<div class="empty-state" style="padding:20px">暂无运行记录</div>`;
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
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
              <span><span class="status-dot ${statusDotClass(j.status)}"></span> <strong>${escapeHtml(jobLabel(j))}</strong></span>
              ${j.status === "running"
                ? `<button class="btn btn-xs btn-ghost job-cancel" data-cancel="${escapeHtml(j.id)}">取消</button>`
                : `<span class="mono" style="font-size:11px;color:#71717A">${escapeHtml(STATUS_LABEL[j.status] || j.status)}</span>`}
            </div>
            <div class="mono" style="font-size:11px;color:#71717A;margin-top:2px">
              ${escapeHtml(j.projectId || "global")} · ${escapeHtml((j.startedAt || "").slice(11))}
            </div>
          </div>`;
      })
      .join("");

    listCol.querySelectorAll(".job-row").forEach((el) => {
      el.addEventListener("click", () => {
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
    logOut.textContent = cur ? cur.logs || "(无日志输出)" : "";
    if (nearBottom) logOut.scrollTop = logOut.scrollHeight;
  }

  async function refresh() {
    try {
      const res = await api.listJobs();
      const prevRunning = new Set(jobs.filter((j) => j.status === "running").map((j) => j.id));
      jobs = res.jobs || [];
      render();
      const stillRunning = jobs.some((j) => j.status === "running");
      const finished = jobs.filter((j) => prevRunning.has(j.id) && j.status !== "running");
      finished.filter((j) => j.action === "agent_revise" || j.action === "render").forEach(announce);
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
      selectedJobId = job.id;
      setOpen(true);
      await refresh();
      if (job.studioUrl) {
        ctx.toast(`已就绪：${job.studioUrl}`);
        window.open(job.studioUrl, "_blank", "noopener");
      } else if (job.artifactUrl && /\.(png|jpg|jpeg|webp)$/i.test(job.artifactUrl)) {
        ctx.toast(`已生成草稿预览图`);
        ctx.openModal(`单镜头草稿预览 · ${job.projectId || ""}`, `
          <div style="display:flex;flex-direction:column;gap:10px">
            <div class="mono" style="font-size:12px;color:#52525B">${escapeHtml(job.logs || "")}</div>
            <img src="${escapeHtml(job.artifactUrl)}?t=${Date.now()}" alt="草稿预览图" style="width:100%;border-radius:8px;border:1px solid rgba(24,24,27,0.12)">
          </div>
        `);
      } else if (job.artifactUrl) {
        ctx.toast(`已生成离线审核页`);
        window.open(job.artifactUrl, "_blank", "noopener");
      } else {
        ctx.toast(`已启动任务：${action}`);
      }
      return job;
    } catch (err) {
      ctx.toast(err.message || "任务启动失败", true);
      throw err;
    }
  }

  /** 打开控制台并选中指定任务（如 Agent 修订）。 */
  async function watch(jobId) {
    selectedJobId = jobId;
    setOpen(true);
    await refresh();
  }

  return { refresh, trigger, setOpen, watch };
}
