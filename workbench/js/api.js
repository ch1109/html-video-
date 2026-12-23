/**
 * 本地工作台 REST API 客户端（零外部依赖）。
 */

async function request(url, options = {}) {
  const resp = await fetch(url, {
    headers: options.body instanceof FormData
      ? {}
      : { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const text = await resp.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text };
  }
  if (!resp.ok) {
    const err = new Error(data?.error || `HTTP ${resp.status}`);
    err.status = resp.status;
    err.code = data?.code;
    err.details = data?.details;
    throw err;
  }
  return data;
}

let enginesPromise = null;

/** 渲染引擎清单（S7）：页面生命周期内只请求一次；失败时清掉缓存以便下次重试。 */
export function getEngines() {
  if (!enginesPromise) {
    enginesPromise = request("/api/engines").catch((err) => {
      enginesPromise = null;
      throw err;
    });
  }
  return enginesPromise;
}

export const api = {
  preferences: () => request("/api/preferences"),
  updatePreferences: (payload) => request("/api/preferences", { method: "POST", body: JSON.stringify(payload) }),
  chooseArt: (id, body) => request(`/api/projects/${encodeURIComponent(id)}/art-direction`, {method:"PUT", body:JSON.stringify(body)}),
  visualReview: (id, v) => request(`/api/projects/${encodeURIComponent(id)}/visual-review?version=${encodeURIComponent(v)}`),
  animatic: (id) => request(`/api/projects/${encodeURIComponent(id)}/animatic`),
  overview: () => request("/api/overview"),
  engines: () => getEngines(),
  benchmark: () => request("/api/benchmark"),
  listProjects: () => request("/api/projects"),
  createProject: (payload) => request("/api/projects", { method: "POST", body: JSON.stringify(payload) }),
  approveProject: (id, payload = {}) => request(`/api/projects/${encodeURIComponent(id)}/approve`, {
    method: "POST",
    body: JSON.stringify(payload),
  }),
  setCover: (id, payload) => request(`/api/projects/${encodeURIComponent(id)}/cover`, {
    method: "POST",
    body: JSON.stringify(payload),
  }),
  deliverProject: (id, payload = {}) => request(`/api/projects/${encodeURIComponent(id)}/deliver`, {
    method: "POST",
    body: JSON.stringify(payload),
  }),
  getProject: (id) => request(`/api/projects/${encodeURIComponent(id)}`),
  // S14：版本、镜头、旁白短句、批注的统一视图；导演可调块读写
  voiceBook: (id) => request(`/api/projects/${encodeURIComponent(id)}/voice-book`),
  evidence: (id) => request(`/api/projects/${encodeURIComponent(id)}/evidence`),
  cite: (id, payload) => request(`/api/projects/${encodeURIComponent(id)}/evidence`, {
    method: "PUT", body: JSON.stringify(payload),
  }),
  reviewMap: (id) => request(`/api/projects/${encodeURIComponent(id)}/review-map`),
  submitDrafts: (id, drafts) => request(`/api/projects/${encodeURIComponent(id)}/submit-drafts`, {
    method: "POST", body: JSON.stringify({ drafts }),
  }),
  getTimeline: (id, version) => request(`/api/projects/${encodeURIComponent(id)}/timeline${version ? `?version=${encodeURIComponent(version)}` : ""}`),
  workState: (id) => request(`/api/projects/${encodeURIComponent(id)}/work-state`),
  versionDiff: (id, a, b) => request(`/api/projects/${encodeURIComponent(id)}/version-diff?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`),
  mediaStill: (id, payload) => request(`/api/projects/${encodeURIComponent(id)}/media-still`, {
    method: "POST",
    body: JSON.stringify(payload),
  }),
  useMedia: (id, payload) => request(`/api/projects/${encodeURIComponent(id)}/media-use`, {
    method: "POST",
    body: JSON.stringify(payload),
  }),
  getCues: (id) => request(`/api/projects/${encodeURIComponent(id)}/cues`),
  saveCues: (id, payload) => request(`/api/projects/${encodeURIComponent(id)}/cues`, {
    method: "PUT",
    body: JSON.stringify(payload),
  }),
  saveScript: (id, script) => request(`/api/projects/${encodeURIComponent(id)}/script`, {
    method: "PUT",
    body: JSON.stringify({ script }),
  }),
  saveStoryboard: (id, storyboard) => request(`/api/projects/${encodeURIComponent(id)}/storyboard`, {
    method: "PUT",
    body: JSON.stringify({ storyboard }),
  }),
  uploadProjectAudio: (id, formData) => request(`/api/projects/${encodeURIComponent(id)}/audio`, {
    method: "POST",
    body: formData,
  }),
  listFeedback: (id) => request(`/api/projects/${encodeURIComponent(id)}/feedback`),
  addFeedback: (id, payload) => request(`/api/projects/${encodeURIComponent(id)}/feedback`, {
    method: "POST",
    body: JSON.stringify(payload),
  }),
  updateFeedback: (id, fbId, patch) => request(`/api/projects/${encodeURIComponent(id)}/feedback/${encodeURIComponent(fbId)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  }),
  qcAck: (id, version, key) => request(`/api/projects/${encodeURIComponent(id)}/qc-ack`, {
    method: "POST", body: JSON.stringify({ version, key }),
  }),
  deleteFeedback: (id, fbId) => request(`/api/projects/${encodeURIComponent(id)}/feedback/${encodeURIComponent(fbId)}`, {
    method: "DELETE",
  }),
  listStyles: () => request("/api/styles"),
  createStyleCandidate: (payload) => request("/api/styles/candidate", {
    method: "POST",
    body: JSON.stringify(payload),
  }),
  promoteStyle: (payload) => request("/api/styles/promote", {
    method: "POST",
    body: JSON.stringify(payload),
  }),
  listRecipes: () => request("/api/recipes"),
  listMedia: ({ q = "", type = "", license = "" } = {}) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (type) sp.set("type", type);
    if (license) sp.set("license", license);
    const suffix = sp.toString() ? `?${sp.toString()}` : "";
    return request(`/api/media${suffix}`);
  },
  uploadMedia: (formData) => request("/api/media/upload", { method: "POST", body: formData }),
  listTasks: (status = "") => request(`/api/tasks${status ? `?status=${encodeURIComponent(status)}` : ""}`),
  createTask: (payload) => request("/api/tasks", { method: "POST", body: JSON.stringify(payload) }),
  uploadTaskMaterial: (taskId, formData) => request(`/api/tasks/${encodeURIComponent(taskId)}/materials`, { method: "POST", body: formData }),
  reviewTask: (taskId, payload) => request(`/api/tasks/${encodeURIComponent(taskId)}/review`, { method: "POST", body: JSON.stringify(payload) }),
  listReferences: () => request("/api/references"),
  getHandoff: (id, ids = []) => request(`/api/projects/${encodeURIComponent(id)}/handoff${ids.length ? `?ids=${encodeURIComponent(ids.join(","))}` : ""}`),
  listRevisions: (id) => request(`/api/projects/${encodeURIComponent(id)}/revisions`),
  inbox: () => request("/api/inbox"),
  getToolbox: () => request("/api/toolbox"),
  listJobs: () => request("/api/jobs"),
  getJob: (jobId) => request(`/api/jobs/${encodeURIComponent(jobId)}`),
  cancelJob: (jobId) => request(`/api/jobs/${encodeURIComponent(jobId)}/cancel`, { method: "POST", body: "{}" }),
  editVariant: (id, version, kind) => request(`/api/projects/${encodeURIComponent(id)}/edit/variant`, {
    method: "POST",
    body: JSON.stringify({ version, kind }),
  }),
  runJob: (action, projectId = null, params = {}) => request("/api/jobs", {
    method: "POST",
    body: JSON.stringify({ action, projectId, params }),
  }),
  checkCompat: (recipeId, targetStyle) => request("/api/promote/compat", {
    method: "POST",
    body: JSON.stringify({ recipeId, targetStyle }),
  }),
  checkMix: (primaryStyle, borrowStyle, aspect) => request("/api/promote/mix", {
    method: "POST",
    body: JSON.stringify({ primaryStyle, borrowStyle, aspect }),
  }),
  triageFeedback: (projectId = "") => request(`/api/promote/triage${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ""}`),
  getProviders: (projectId = "") => request(`/api/acquire/providers${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ""}`),
  acquireSearch: (payload) => request("/api/acquire/search", {
    method: "POST",
    body: JSON.stringify(payload),
  }),
  getPipeline: (id) => request(`/api/projects/${encodeURIComponent(id)}/pipeline`),
  draftStoryboard: (id, payload = {}) => request(`/api/projects/${encodeURIComponent(id)}/draft-storyboard`, {
    method: "POST",
    body: JSON.stringify(payload),
  }),
  cloneProject: (id, payload) => request(`/api/projects/${encodeURIComponent(id)}/clone`, {
    method: "POST",
    body: JSON.stringify(payload),
  }),
  updateProjectMeta: (id, patch) => request(`/api/projects/${encodeURIComponent(id)}/meta`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  }),
  ledger: () => request("/api/ledger"),
};

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** 校验颜色值仅允许合法 hex / rgb(a) / hsl(a) / 常规命名色，防止内联 style 注入。 */
export function safeColorCss(val, fallback = "#18181B") {
  const s = String(val ?? "").trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(s)) return s;
  if (/^(rgba?|hsla?)\(\s*[\d.%\s,/+-]+\)$/.test(s)) return s;
  if (/^[a-zA-Z]{2,24}$/.test(s)) return s;
  return fallback;
}

/** 批注状态的中文名与徽标样式（S6-W1 状态机）。 */
export const FEEDBACK_STATUS = {
  open: { label: "待处理", cls: "fb-st-open" },
  in_progress: { label: "修订中", cls: "fb-st-progress" },
  fixed: { label: "待你确认", cls: "fb-st-fixed" },
  verified: { label: "已确认", cls: "fb-st-verified" },
  reopened: { label: "已退回", cls: "fb-st-reopened" },
  ignored: { label: "不改", cls: "fb-st-ignored" },
};

export const PENDING_STATUSES = new Set(["open", "reopened"]);

/** 分:秒.百分秒（真实秒数，与时间输入框一致）；帧号由调用方另行以 F#### 显示。fps 参数保留以兼容旧调用。 */
export function fmtTimecode(sec, fps = 30) { // eslint-disable-line no-unused-vars
  const cs = Math.round(Math.max(0, Number(sec || 0)) * 100);
  const m = Math.floor(cs / 6000);
  const rest = cs - m * 6000;
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(m)}:${pad(Math.floor(rest / 100))}.${pad(rest % 100)}`;
}
