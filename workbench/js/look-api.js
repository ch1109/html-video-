/** 风格与动效库的接口。独立于 api.js，剪辑台也能直接引用。 */
async function call(url, body) {
  const r = await fetch(url, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || `请求失败（${r.status}）`), { code: d.code, details: d.details, status: r.status });
  return d;
}
export const looks = {
  list: (q = {}) => call(`/api/looks?${new URLSearchParams(Object.entries(q).filter(([, v]) => v))}`),
  get: (id, rev, q = {}) => { const s = new URLSearchParams(Object.entries({ revision: rev, ...q }).filter(([, x]) => x)); return call(`/api/looks/${id}${s.size ? `?${s}` : ""}`); },
  act: (action, body = {}) => call(`/api/looks/${action}`, body),
  project: (pid, action, body = {}) => call(`/api/projects/${encodeURIComponent(pid)}/look/${action}`, body),
  projects: async () => (await call("/api/projects")).projects || [],
};
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
