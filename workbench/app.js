/**
 * 工作台前端主入口：路由、全局状态、顶部工具栏与 Modal/Toast 管理。
 */
import { api, escapeHtml } from "./js/api.js";
import { createJobController } from "./js/jobs.js";
import { openNewProjectModal, renderProjectsView } from "./js/projects.js";
import { renderReviewView } from "./js/review.js";
import { renderStoryboardView } from "./js/storyboard.js";
import { renderAssetsView } from "./js/assets.js";
import { renderTasksView } from "./js/tasks.js";

const mainCanvas = document.getElementById("main-canvas");
const topbarTitle = document.getElementById("topbar-title");
const topbarCrumb = document.getElementById("topbar-crumb");
const topbarActions = document.getElementById("topbar-actions");
const sidebarName = document.getElementById("sidebar-project-name");
const sidebarMeta = document.getElementById("sidebar-project-meta");
const modalBackdrop = document.getElementById("modal-backdrop");
const modalTitle = document.getElementById("modal-title");
const modalBody = document.getElementById("modal-body");
const toastStack = document.getElementById("toast-stack");

const state = {
  route: "projects",
  activeProjectId: null,
  projectsCache: [],
};

function toast(message, isError = false) {
  const el = document.createElement("div");
  el.className = `toast ${isError ? "is-error" : ""}`;
  el.textContent = message;
  toastStack.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

// 弹窗可访问性：记住触发点、初始焦点进弹窗、Tab 不出弹窗、Esc 关闭、关闭后焦点回到触发点
let modalReturnFocus = null;
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

function modalFocusables() {
  return [...document.getElementById("modal-dialog").querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
}

function openModal(title, htmlContent) {
  if (modalBackdrop.hidden) modalReturnFocus = document.activeElement;
  modalTitle.textContent = title;
  modalBody.innerHTML = htmlContent;
  modalBackdrop.hidden = false;
  // 调用方随后若自行 focus（如确认框聚焦「继续编辑」）会覆盖这里
  (modalFocusables().find((el) => el.id !== "modal-close") || document.getElementById("modal-close")).focus({ preventScroll: true });
}

function closeModal() {
  if (modalBackdrop.hidden) return;
  modalBackdrop.hidden = true;
  modalBody.innerHTML = "";
  const back = modalReturnFocus;
  modalReturnFocus = null;
  if (back && document.contains(back)) back.focus({ preventScroll: true });
}

document.addEventListener("keydown", (e) => {
  if (modalBackdrop.hidden) return;
  if (e.key === "Escape") {
    e.preventDefault();
    closeModal();
    return;
  }
  if (e.key !== "Tab") return;
  const els = modalFocusables();
  if (!els.length) return;
  const first = els[0];
  const last = els[els.length - 1];
  if (e.shiftKey && (document.activeElement === first || !modalBackdrop.contains(document.activeElement))) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (document.activeElement === last || !modalBackdrop.contains(document.activeElement))) {
    e.preventDefault();
    first.focus();
  }
});

document.getElementById("modal-close").addEventListener("click", closeModal);
modalBackdrop.addEventListener("click", (e) => {
  if (e.target === modalBackdrop) closeModal();
});

const ctx = {
  state,
  toast,
  openModal,
  closeModal,
  selectProject,
  navigate,
  jobs: null,
  onJobRefresh: null,
  onJobCompleted: async () => {
    if (typeof ctx.onJobRefresh === "function") {
      try {
        const handled = await ctx.onJobRefresh();
        if (handled) return;
      } catch {
        // 回退完整重绘
      }
    }
    if (state.route !== "assets") {
      renderCurrentRoute();
    }
  },
};

const jobs = createJobController(ctx);
ctx.jobs = jobs;

function selectProject(pid) {
  state.activeProjectId = pid;
  const found = state.projectsCache.find((p) => p.projectId === pid);
  if (found) {
    sidebarName.textContent = found.title || found.projectId;
    const d = found.delivery || {};
    sidebarMeta.textContent = `${found.projectId} · ${d.width || 1080}×${d.height || 1920}`;
  } else if (pid) {
    sidebarName.textContent = pid;
    sidebarMeta.textContent = pid;
  } else {
    sidebarName.textContent = "未选择项目";
    sidebarMeta.textContent = "—";
  }
}

async function ensureActiveProject() {
  const res = await api.listProjects();
  state.projectsCache = res.projects || [];
  if (!state.activeProjectId || !state.projectsCache.some((p) => p.projectId === state.activeProjectId)) {
    // 默认选「我的作品」里最该处理的：待你确认的修订 → 最近活跃的进行中项目 → 有成片的；标杆、测试、已归档的不默认选中
    const bench = (p) => Boolean(p.archived) || (p.tags || []).some((t) => /标杆|测试|样例/.test(t));
    const ts = (p) => Date.parse(p.updatedAt || p.createdAt || "") || Number(p.mtime || 0) * 1000;
    const mine = state.projectsCache.filter((p) => !bench(p)).sort((a, b) => ts(b) - ts(a));
    const preferred =
      mine.find((p) => p.fixedFeedbackCount > 0) ||
      mine.find((p) => p.status !== "approved") ||
      mine.find((p) => p.exportCount > 0) ||
      mine[0] ||
      state.projectsCache[0];
    if (preferred) selectProject(preferred.projectId);
  } else {
    selectProject(state.activeProjectId);
  }
  return state.projectsCache;
}

function updateTopbar() {
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.route === state.route);
  });

  const pid = state.activeProjectId;
  if (state.route === "projects") {
    topbarTitle.textContent = "项目总览";
    topbarCrumb.textContent = "projects/";
    topbarActions.innerHTML = `
      <button class="btn btn-ghost btn-sm" id="tb-sync">刷新索引</button>
      <button class="btn btn-primary btn-sm" id="tb-new">+ 新建项目</button>
    `;
    document.getElementById("tb-sync").addEventListener("click", () => jobs.trigger("sync_registry"));
    document.getElementById("tb-new").addEventListener("click", () => openNewProjectModal(ctx));
  } else if (state.route === "review") {
    topbarTitle.textContent = "审片与对照";
    topbarCrumb.textContent = pid ? `projects/${pid}/exports/` : "未选择项目";
    topbarActions.innerHTML = `
      <button class="btn btn-ghost btn-sm" id="tb-static">导出离线审核页</button>
      <button class="btn btn-ghost btn-sm" id="tb-studio" hidden>引擎 Studio</button>
      <button class="btn btn-primary btn-sm" id="tb-check">执行质检 (check)</button>
    `;
    document.getElementById("tb-static").addEventListener("click", () => pid && jobs.trigger("export_static_review", pid));
    const studioBtn = document.getElementById("tb-studio");
    studioBtn.addEventListener("click", () => pid && jobs.trigger("open_engine_studio", pid));
    // 按项目引擎显示对应 Studio（HyperFrames 预览 / Remotion Studio / 打开导演 HTML）；引擎不提供则隐藏
    const proj = state.projectsCache.find((p) => p.projectId === pid);
    api.engines().then((res) => {
      const eng = (res.engines || []).find((e) => e.id === ((proj && proj.engine) || res.default || "hyperframes"));
      if (eng && eng.studioLabel && document.body.contains(studioBtn)) {
        studioBtn.textContent = eng.studioLabel;
        studioBtn.hidden = false;
      }
    }).catch(() => {});
    document.getElementById("tb-check").addEventListener("click", () => pid && jobs.trigger("check", pid));
  } else if (state.route === "storyboard") {
    topbarTitle.textContent = "分镜与配方编排";
    topbarCrumb.textContent = pid ? `projects/${pid}/plan/storyboard.json` : "未选择项目";
    topbarActions.innerHTML = `
      <button class="btn btn-ghost btn-sm" id="tb-plan">编译时间轴 (plan)</button>
      <button class="btn btn-ghost btn-sm" id="tb-asm">配方装配 (assemble)</button>
      <button class="btn btn-ghost btn-sm" id="tb-chk">检查 (check)</button>
      <button class="btn btn-ghost btn-sm" id="tb-revise">进入修订 (revise)</button>
      <button class="btn btn-primary btn-sm" id="tb-rnd">导出成片 (render)</button>
    `;
    document.getElementById("tb-plan").addEventListener("click", () => pid && jobs.trigger("plan", pid));
    document.getElementById("tb-asm").addEventListener("click", () => pid && jobs.trigger("assemble", pid));
    document.getElementById("tb-chk").addEventListener("click", () => pid && jobs.trigger("check", pid));
    document.getElementById("tb-revise").addEventListener("click", () => {
      if (!pid) return;
      jobs.trigger("revise", pid, { kind: "scene_text", reason: "工作台手动修改分镜后触发局部修订" });
    });
    document.getElementById("tb-rnd").addEventListener("click", () => pid && jobs.trigger("render", pid));
  } else if (state.route === "tasks") {
    topbarTitle.textContent = "任务";
    topbarCrumb.textContent = "tasks/ · inbox/<任务号>/";
    topbarActions.innerHTML = "";
  } else if (state.route === "assets") {
    topbarTitle.textContent = "资产与基因库";
    topbarCrumb.textContent = "styles/ · scenes/ · media/catalog.json";
    topbarActions.innerHTML = `
      <button class="btn btn-ghost btn-sm" id="tb-sync2">同步目录索引</button>
    `;
    document.getElementById("tb-sync2").addEventListener("click", () => jobs.trigger("sync_registry"));
  }
}

async function renderCurrentRoute() {
  // 连续触发（如双击）时只让最后一次渲染落地，过期的渲染在异步加载后自行退出
  const seq = (ctx.renderSeq = (ctx.renderSeq || 0) + 1);
  ctx.onJobRefresh = null;
  await ensureActiveProject();
  if (seq !== ctx.renderSeq) return;
  updateTopbar();
  try {
    if (state.route === "projects") {
      await renderProjectsView(mainCanvas, ctx);
    } else if (state.route === "review") {
      await renderReviewView(mainCanvas, ctx, seq);
    } else if (state.route === "storyboard") {
      await renderStoryboardView(mainCanvas, ctx);
    } else if (state.route === "assets") {
      await renderAssetsView(mainCanvas, ctx);
    } else if (state.route === "tasks") {
      await renderTasksView(mainCanvas, ctx);
    }
  } catch (err) {
    mainCanvas.innerHTML = `<div class="panel"><div class="error-banner">${escapeHtml(err.message || "页面加载失败")}</div></div>`;
  }
}

// 由 navigate() 主动改写的 hash：对应的 hashchange 不再重复渲染（否则同一页面渲染两次，后一次会冲掉跳转意图）
let selfSetHash = null;

function navigate(route, projectId = null, updateHash = true) {
  state.route = route;
  if (projectId) selectProject(projectId);
  if (updateHash) {
    const hash = projectId && !["projects", "assets", "tasks"].includes(route)
      ? `#${route}/${encodeURIComponent(projectId)}`
      : `#${route}`;
    if (window.location.hash !== hash) {
      selfSetHash = hash;
      window.location.hash = hash;
    }
  }
  renderCurrentRoute();
}

function parseHash() {
  if (selfSetHash && window.location.hash === selfSetHash) {
    selfSetHash = null;
    return;
  }
  selfSetHash = null;
  const raw = (window.location.hash || "#projects").slice(1);
  const [routePart, pidPart] = raw.split("/");
  const validRoutes = new Set(["tasks", "projects", "review", "storyboard", "assets"]);
  const route = validRoutes.has(routePart) ? routePart : "projects";
  const pid = pidPart ? decodeURIComponent(pidPart) : null;
  navigate(route, pid, false);
}

document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => navigate(btn.dataset.route, state.activeProjectId));
});

document.getElementById("btn-run-doctor").addEventListener("click", () => {
  jobs.trigger("doctor");
});
document.getElementById("btn-run-regression").addEventListener("click", () => {
  jobs.trigger("min_regression");
});

window.addEventListener("hashchange", parseHash);

// 初始化
parseHash();
jobs.refresh();
