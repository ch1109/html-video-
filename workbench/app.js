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
import { renderInboxView, collectTodos } from "./js/inbox.js";
import { renderVideosView } from "./js/videos.js";
import { renderWatchView } from "./js/watch.js";
import { renderSystemView } from "./js/system.js";
import { renderToolboxView } from "./js/toolbox.js";

const mainCanvas = document.getElementById("main-canvas");
const topbarTitle = document.getElementById("topbar-title");
const topbarCrumb = document.getElementById("topbar-crumb");
const topbarActions = document.getElementById("topbar-actions");
const navBadge = document.getElementById("nav-badge");
const navAdv = document.getElementById("nav-adv");
const advSwitch = document.getElementById("adv-switch");
const advHint = document.getElementById("adv-hint");
const modalBackdrop = document.getElementById("modal-backdrop");
const modalTitle = document.getElementById("modal-title");
const modalBody = document.getElementById("modal-body");
const toastStack = document.getElementById("toast-stack");

// S15：默认三页 + 看片；高级功能里是原来的完整页面（旧地址直接打开它们并自动打开高级功能）
const MAIN_ROUTES = new Set(["inbox", "tasks", "videos", "watch"]);
const ADV_ROUTES = new Set(["storyboard", "review", "projects", "assets", "toolbox", "system"]);
const ROUTE_ALIAS = { shot: "storyboard", library: "assets" };
const ADV_KEY = "avs.advanced";

const state = {
  route: "inbox",
  activeProjectId: null,
  projectsCache: [],
  params: {},
  advanced: localStorage.getItem(ADV_KEY) === "1",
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
  document.getElementById("modal-dialog").classList.remove("modal-wide");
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
  if (back && back !== document.body && document.contains(back)) back.focus({ preventScroll: true });
  // 触发按钮已随页面重画消失（如交出意见后决定区换了按钮）：焦点落到决定区，不丢回页面顶端
  else document.querySelector("#wz-decide button:not([disabled]), #wz-decide summary")?.focus({ preventScroll: true });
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

let pollTimer = null;

/** 页面级轮询：只在页面可见时跑，切换页面时自动停止。 */
function setPoller(fn, ms = 5000) {
  clearInterval(pollTimer);
  pollTimer = null;
  if (!fn) return;
  pollTimer = setInterval(() => {
    if (document.visibilityState === "visible") fn();
  }, ms);
}

async function refreshBadge(pre = null) {
  try {
    const [projects, tasks, inbox] = pre || await Promise.all([
      api.listProjects().then((r) => { state.projectsCache = r.projects || []; return state.projectsCache; }), api.listTasks().then((r) => r.tasks || []), api.inbox(),
    ]);
    const n = collectTodos(projects, tasks, inbox).length;
    navBadge.textContent = String(n);
    navBadge.hidden = !n;
    navBadge.setAttribute("aria-label", `${n} 件事等你`);
  } catch {
    // 角标只是提示，失败不打扰
  }
}

function setAdvanced(on, { silent = false } = {}) {
  state.advanced = Boolean(on);
  localStorage.setItem(ADV_KEY, state.advanced ? "1" : "0");
  document.body.classList.toggle("is-advanced", state.advanced);
  navAdv.hidden = !state.advanced;
  advHint.hidden = state.advanced;
  advSwitch.setAttribute("aria-pressed", String(state.advanced));
  if (state.advanced && !silent) toast("已打开高级功能：左侧多了分镜精修、完整审片台、作品管理、风格与素材库、工具箱、运行环境");
}

advSwitch.addEventListener("click", () => {
  setAdvanced(!state.advanced);
  if (!state.advanced && ADV_ROUTES.has(state.route)) navigate("inbox");
});

const ctx = {
  state,
  toast,
  openModal,
  closeModal,
  selectProject,
  navigate,
  setPoller,
  refreshBadge,
  setAdvanced,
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
    if (!["assets", "toolbox", "watch"].includes(state.route)) {
      renderCurrentRoute();
    }
  },
};

const jobs = createJobController(ctx);
ctx.jobs = jobs;

function selectProject(pid) {
  state.activeProjectId = pid || null;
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

const TITLES = {
  inbox: "待我处理", tasks: "任务进度", videos: "全部视频", watch: "看片",
  storyboard: "分镜精修", review: "完整审片台", projects: "作品管理", assets: "风格与素材库", toolbox: "工具箱", system: "运行环境",
};

function updateTopbar() {
  document.querySelectorAll(".nav-item").forEach((btn) => {
    const r = btn.dataset.route;
    btn.classList.toggle("active", r === state.route || (state.route === "watch" && r === "inbox" && state.params.from !== "videos")
      || (state.route === "watch" && r === "videos" && state.params.from === "videos"));
    if (btn.classList.contains("active")) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  });
  // 默认四页自带大标题，顶栏只在高级功能页显示（避免标题重复、腾出首屏）
  document.body.classList.toggle("is-main-route", MAIN_ROUTES.has(state.route));
  topbarTitle.textContent = TITLES[state.route] || "";
  topbarCrumb.textContent = "";
  topbarActions.innerHTML = "";
  const pid = state.activeProjectId;
  const projTitle = (state.projectsCache.find((p) => p.projectId === pid) || {}).title || "";

  if (state.route === "projects") {
    topbarActions.innerHTML = `<button class="btn btn-primary btn-sm" id="tb-new">新建空白项目</button>`;
    document.getElementById("tb-new").addEventListener("click", () => openNewProjectModal(ctx));
  } else if (state.route === "review") {
    topbarCrumb.textContent = projTitle;
    topbarActions.innerHTML = `
      <button class="btn btn-ghost btn-sm" id="tb-static">导出离线看片页</button>
      <button class="btn btn-ghost btn-sm" id="tb-studio" hidden>打开制作工具</button>
      <button class="btn btn-primary btn-sm" id="tb-check">重新自动检查</button>
    `;
    document.getElementById("tb-static").addEventListener("click", () => pid && jobs.trigger("export_static_review", pid));
    const studioBtn = document.getElementById("tb-studio");
    studioBtn.addEventListener("click", () => pid && jobs.trigger("open_engine_studio", pid));
    const proj = state.projectsCache.find((p) => p.projectId === pid);
    api.engines().then((res) => {
      const eng = (res.engines || []).find((e) => e.id === ((proj && proj.engine) || res.default || "hyperframes"));
      if (eng && eng.studioLabel && document.body.contains(studioBtn)) {
        studioBtn.title = eng.studioLabel;
        studioBtn.hidden = false;
      }
    }).catch(() => {});
    document.getElementById("tb-check").addEventListener("click", () => pid && jobs.trigger("check", pid));
  } else if (state.route === "storyboard") {
    topbarCrumb.textContent = projTitle;
    const proj = state.projectsCache.find((p) => p.projectId === pid) || {};
    const approved = proj.status === "approved";
    // 「生成视频」按当前状态补齐装配 / 检查再出片（studio rebuild）；已验收的视频不能改
    topbarActions.innerHTML = `
      <button class="btn btn-ghost btn-sm" id="tb-plan" title="plan：改了稿子或分镜后，让每一幕重新对齐口播" hidden>重新排时间</button>
      <button class="btn btn-ghost btn-sm" id="tb-asm" title="assemble：按选好的镜头模板把画面拼出来" hidden>按模板生成画面</button>
      <button class="btn btn-ghost btn-sm" id="tb-chk" title="check：检查画面、声音、时长有没有问题">自动检查</button>
      <button class="btn btn-primary btn-sm" id="tb-rnd" ${approved ? "disabled" : ""}
        title="${approved ? "已验收的视频不能再改：先在「作品管理」里复制一份" : "按需要补齐前面的步骤，再生成新的一版视频（几分钟）"}">生成视频</button>
    `;
    // 「重新排时间 / 按模板生成画面」只对按镜头模板装配的视频有意义；Agent 手写画面的视频不显示
    api.engines().then((res) => {
      const eng = (res.engines || []).find((e) => e.id === (proj.engine || res.default || "hyperframes"));
      const canAsm = Boolean(eng?.supports?.assemble);
      for (const id of ["tb-plan", "tb-asm"]) {
        const b = document.getElementById(id);
        if (b) b.hidden = !canAsm;
      }
    }).catch(() => {});
    document.getElementById("tb-plan").addEventListener("click", () => pid && jobs.trigger("plan", pid));
    document.getElementById("tb-asm").addEventListener("click", () => pid && jobs.trigger("assemble", pid));
    document.getElementById("tb-chk").addEventListener("click", () => pid && jobs.trigger("check", pid));
    document.getElementById("tb-rnd").addEventListener("click", () => pid && !approved
      && jobs.trigger("render", pid, { auto: true, changes: "工作台：重新生成视频" }));
  } else if (state.route === "assets") {
    topbarActions.innerHTML = `<button class="btn btn-ghost btn-sm" id="tb-sync2" title="sync_registry">重新整理目录</button>`;
    document.getElementById("tb-sync2").addEventListener("click", () => jobs.trigger("sync_registry"));
  }
}

async function renderCurrentRoute() {
  // 连续触发（如双击）时只让最后一次渲染落地，过期的渲染在异步加载后自行退出
  const seq = (ctx.renderSeq = (ctx.renderSeq || 0) + 1);
  ctx.onJobRefresh = null;
  setPoller(null);
  await ensureActiveProject();
  if (seq !== ctx.renderSeq) return;
  updateTopbar();
  if (state.route !== "inbox") refreshBadge();
  try {
    if (state.route === "inbox") {
      await renderInboxView(mainCanvas, ctx);
    } else if (state.route === "videos") {
      await renderVideosView(mainCanvas, ctx);
    } else if (state.route === "watch") {
      await renderWatchView(mainCanvas, ctx, seq);
    } else if (state.route === "system") {
      await renderSystemView(mainCanvas, ctx);
    } else if (state.route === "projects") {
      await renderProjectsView(mainCanvas, ctx);
    } else if (state.route === "review") {
      await renderReviewView(mainCanvas, ctx, seq);
    } else if (state.route === "storyboard") {
      await renderStoryboardView(mainCanvas, ctx);
    } else if (state.route === "assets") {
      await renderAssetsView(mainCanvas, ctx);
    } else if (state.route === "toolbox") {
      await renderToolboxView(mainCanvas, ctx);
    } else if (state.route === "tasks") {
      await renderTasksView(mainCanvas, ctx);
    }
  } catch (err) {
    mainCanvas.innerHTML = `<div class="panel"><div class="error-banner">${escapeHtml(err.message || "页面加载失败")}</div></div>`;
  }
}

// 由 navigate() 主动改写的 hash：对应的 hashchange 不再重复渲染（否则同一页面渲染两次，后一次会冲掉跳转意图）
let selfSetHash = null;

function buildHash(route, projectId, params) {
  const q = new URLSearchParams(Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== null && v !== "")).toString();
  const base = projectId && !["inbox", "tasks", "videos", "projects", "assets", "toolbox", "system"].includes(route)
    ? `#${route}/${encodeURIComponent(projectId)}`
    : `#${route}`;
  return q ? `${base}?${q}` : base;
}

function navigate(route, projectId = null, updateHash = true, params = {}) {
  route = ROUTE_ALIAS[route] || route;
  if (ADV_ROUTES.has(route) && !state.advanced) setAdvanced(true);
  state.route = route;
  state.params = params || {};
  if (projectId) selectProject(projectId);
  if (updateHash) {
    const hash = buildHash(route, projectId || (route === "watch" ? state.activeProjectId : null), state.params);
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
  // 不带地址打开时，地址栏补成 #inbox（与页面一致，刷新也回到这里）
  if (!window.location.hash) history.replaceState(null, "", "#inbox");
  const raw = (window.location.hash || "#inbox").slice(1);
  const [pathPart, queryPart] = raw.split("?");
  const [routePart, pidPart] = pathPart.split("/");
  const r = ROUTE_ALIAS[routePart] || routePart;
  const route = MAIN_ROUTES.has(r) || ADV_ROUTES.has(r) ? r : "inbox";
  const pid = pidPart ? decodeURIComponent(pidPart) : null;
  const params = Object.fromEntries(new URLSearchParams(queryPart || ""));
  if (route === "watch" && !pid) {
    navigate("inbox");
    return;
  }
  navigate(route, pid, false, params);
}

document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => navigate(btn.dataset.route, state.activeProjectId));
});


window.addEventListener("hashchange", parseHash);

// 初始化
setAdvanced(state.advanced, { silent: true });
parseHash();
jobs.refresh();
