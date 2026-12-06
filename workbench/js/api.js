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

export const api = {
  overview: () => request("/api/overview"),
  benchmark: () => request("/api/benchmark"),
  listProjects: () => request("/api/projects"),
  createProject: (payload) => request("/api/projects", { method: "POST", body: JSON.stringify(payload) }),
  getProject: (id) => request(`/api/projects/${encodeURIComponent(id)}`),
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
  deleteFeedback: (id, fbId) => request(`/api/projects/${encodeURIComponent(id)}/feedback/${encodeURIComponent(fbId)}`, {
    method: "DELETE",
  }),
  listStyles: () => request("/api/styles"),
  createStyleCandidate: (payload) => request("/api/styles/candidate", {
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
  listReferences: () => request("/api/references"),
  listJobs: () => request("/api/jobs"),
  getJob: (jobId) => request(`/api/jobs/${encodeURIComponent(jobId)}`),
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
  getProviders: (projectId = "") => request(`/api/acquire/providers${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ""}`),
  acquireSearch: (payload) => request("/api/acquire/search", {
    method: "POST",
    body: JSON.stringify(payload),
  }),
};

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function fmtTimecode(sec, fps = 30) {
  const s = Math.max(0, Number(sec || 0));
  const m = Math.floor(s / 60);
  const rem = Math.floor(s % 60);
  const frames = Math.floor((s - Math.floor(s)) * fps);
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(m)}:${pad(rem)}.${pad(frames)}`;
}
