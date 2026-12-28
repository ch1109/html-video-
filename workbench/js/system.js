/**
 * 高级功能 · 运行环境：页内直出结构化「环境健康矩阵卡片」，裸 JSON 退居折叠诊断区。
 */
import { api, escapeHtml } from "./api.js";

// 自检项的界面名（原名放悬停提示）
const CHECK_NAMES = {
  node: "Node.js", ffmpeg: "视频处理（ffmpeg）", ffprobe: "视频信息读取（ffprobe）", python: "Python",
  hyperframes: "HyperFrames 渲染器", chrome: "无头浏览器", "hf-telemetry": "关闭 HyperFrames 数据上报",
  remotion: "Remotion 渲染器", "remotion-browser": "Remotion 用的浏览器", mcp: "Agent 接口（MCP）",
  "align:funasr": "中文口播识别（FunASR）", "align:whisperx": "多语种口播识别（WhisperX）", "align:whisper-cli": "口播转写（whisper）",
};
const checkName = (n) => CHECK_NAMES[n] || (String(n).startsWith("font:") ? `字体 · ${String(n).slice(5)}` : n);

function checkGroupOf(name) {
  const n = String(name || "");
  if (["node", "hyperframes", "chrome", "hf-telemetry", "remotion", "remotion-browser"].includes(n)) return "渲染与浏览器";
  if (["ffmpeg", "ffprobe"].includes(n)) return "音视频引擎";
  if (n === "python" || n.startsWith("align:")) return "口播与识别";
  return "字体与接口";
}

/** 从任务日志里取最后一个 JSON 结果（studio doctor / min_regression 的输出）。 */
function lastJson(text) {
  const t = String(text || "");
  const end = t.lastIndexOf("}");
  const starts = [];
  if (t.startsWith("{")) starts.push(0);
  for (let i = t.indexOf("\n{"); i >= 0; i = t.indexOf("\n{", i + 1)) starts.push(i + 1);
  for (const from of starts.reverse()) {
    try {
      return JSON.parse(t.slice(from, end + 1));
    } catch {
      // 不是完整 JSON，继续往前找
    }
  }
  return null;
}

/** 一条任务的结论：一句话 + 全部检查项 + 不正常的项。 */
function verdict(job) {
  if (!job) return null;
  const when = (job.finishedAt || job.startedAt || "").replace("T", " ").slice(5, 16);
  if (job.status === "running") return { cls: "run", text: "正在运行…", when, checks: [], bad: [], raw: null };
  const out = lastJson(job.logs);
  const checks = (out?.checks || []).map((c) => ({
    name: c.name,
    ok: c.ok ?? c.state === "pass",
    note: String(c.detail || c.value || "").trim(),
  }));
  const bad = checks.filter((c) => !c.ok);
  if (job.status === "failed" && !checks.length) {
    return { cls: "bad", text: `没跑完：${job.failure?.message || "详情见后台任务日志"}`, when, checks: [], bad: [], raw: out };
  }
  if (!checks.length) return { cls: job.status === "failed" ? "bad" : "ok", text: job.status === "failed" ? "没成功，详情见后台任务日志" : "已完成", when, checks: [], bad: [], raw: out };
  return bad.length
    ? { cls: "bad", text: `${checks.length} 项里有 ${bad.length} 项不正常`, when, checks, bad, raw: out }
    : { cls: "ok", text: `全部正常（${checks.length} 项）`, when, checks, bad: [], raw: out };
}

function renderHealthMatrix(v) {
  if (!v || !v.checks.length) {
    return `
      <section class="panel sys-health-card">
        <div class="section-head">
          <div>
            <h3 class="section-title">环境健康矩阵</h3>
            <span class="section-sub">${v?.cls === "run" ? "正在采集本机依赖状态…" : "尚未生成结构化诊断记录，点击「检查运行环境」立即检测。"}</span>
          </div>
          <button class="btn btn-primary btn-sm" type="button" data-run="doctor">立即检查</button>
        </div>
      </section>`;
  }
  const order = ["渲染与浏览器", "音视频引擎", "口播与识别", "字体与接口"];
  const byGroup = new Map(order.map((g) => [g, []]));
  for (const c of v.checks) {
    const g = checkGroupOf(c.name);
    if (!byGroup.has(g)) byGroup.set(g, []);
    byGroup.get(g).push(c);
  }
  const okCount = v.checks.filter((c) => c.ok).length;
  return `
    <section class="panel sys-health-card" aria-label="环境健康矩阵">
      <div class="section-head">
        <div class="u-row u-row-wrap">
          <h3 class="section-title">环境健康矩阵</h3>
          <span class="sys-verdict sys-verdict--${v.cls} mono">${okCount} / ${v.checks.length} 项就绪</span>
          <span class="section-sub mono">最近检测 ${escapeHtml(v.when)}</span>
        </div>
        <button class="btn btn-sm" type="button" data-run="doctor">重新检测</button>
      </div>
      <div class="sys-health-grid">
        ${order.map((g) => {
          const list = byGroup.get(g) || [];
          if (!list.length) return "";
          const gOk = list.filter((x) => x.ok).length;
          return `
            <div class="sys-health-group">
              <div class="sys-group-head">
                <span>${escapeHtml(g)}</span>
                <span class="mono">${gOk}/${list.length}</span>
              </div>
              <ul class="sys-check-list">
                ${list.map((c) => `
                  <li class="sys-check-item${c.ok ? "" : " is-bad"}" title="${escapeHtml(c.name)}${c.note ? ` · ${escapeHtml(c.note)}` : ""}">
                    <span class="status-dot ${c.ok ? "dot-pass" : "dot-fail"}" aria-hidden="true"></span>
                    <span class="sys-check-name">${escapeHtml(checkName(c.name))}</span>
                    <span class="sys-check-detail mono">${escapeHtml(c.note ? c.note.slice(0, 34) : (c.ok ? "就绪" : "异常"))}</span>
                  </li>`).join("")}
              </ul>
            </div>`;
        }).join("")}
      </div>
      ${v.raw ? `
        <details class="sys-raw-fold">
          <summary>查看原始诊断 JSON（排查专用）</summary>
          <pre class="u-code-box mono sys-raw-pre">${escapeHtml(JSON.stringify(v.raw, null, 2))}</pre>
        </details>` : ""}
    </section>`;
}

const ITEMS = [
  ["doctor", "检查运行环境", "检测浏览器、ffmpeg、Python 依赖、口播识别与本地字体是否齐全（约 1 分钟）。", "doctor"],
  ["min_regression", "跑一遍系统自测", "用几条标准样例把整条流程跑一遍，只在系统出问题时用（约几分钟）。", "最小回归集 AT-11/12/30"],
  ["sync_registry", "重新整理目录", "重新扫描风格、镜头模板和素材目录。新增了文件但页面上没出现时用。", "sync_registry"],
];

export async function renderSystemView(el, ctx) {
  el.innerHTML = `
    <div class="page-wide sys-page">
      <header class="page-head">
        <h2 class="page-h">运行环境</h2>
        <p class="page-lede">查看本机渲染与音视频依赖健康度，仅在排查异常时使用。</p>
      </header>
      <div id="sys-health-host"></div>
      <section class="sys-list">
        ${ITEMS.map(([action, name, desc, code]) => `
          <div class="sys-row">
            <div><b>${escapeHtml(name)}</b><p>${escapeHtml(desc)}</p><div class="sys-result" data-result="${action}" aria-live="polite"></div></div>
            <button class="btn btn-sm" type="button" data-run="${action}" title="${escapeHtml(code)}">开始</button>
          </div>`).join("")}
        <div class="sys-row">
          <div><b>后台任务日志</b><p>正在跑和最近跑过的任务，以及每个任务的完整输出。</p></div>
          <button class="btn btn-sm" type="button" id="sys-jobs">打开日志</button>
        </div>
        <div class="sys-row">
          <div><b>批量与分析</b><p>查看跨项目成本账本、渲染基线，以及批量归档或新建空白项目。</p></div>
          <button class="btn btn-sm" type="button" id="sys-projects">前往批量与分析</button>
        </div>
      </section>
    </div>`;

  const bindRunButtons = (root) => {
    root.querySelectorAll("[data-run]").forEach((b) => b.addEventListener("click", () => {
      document.body.classList.add("show-jobs");
      ctx.jobs.trigger(b.dataset.run).then(() => ctx.jobs.setOpen(true)).catch(() => {});
    }));
  };
  bindRunButtons(el);
  el.querySelector("#sys-jobs").addEventListener("click", () => {
    document.body.classList.add("show-jobs");
    ctx.jobs.setOpen(true);
  });
  el.querySelector("#sys-projects").addEventListener("click", () => ctx.navigate("projects"));

  // 每项显示最近一次结果，并在顶部渲染结构化环境健康矩阵
  try {
    const list = (await api.listJobs()).jobs || [];
    let doctorVerdict = null;
    for (const [action] of ITEMS) {
      const last = list.find((j) => j.action === action);
      const box = el.querySelector(`[data-result="${action}"]`);
      if (!last) continue;
      const full = last.status === "running" ? last : ((await api.getJob(last.id)).job || last);
      const v = verdict(full);
      if (action === "doctor") doctorVerdict = v;
      if (!v || !box) continue;
      box.innerHTML = `<span class="sys-verdict sys-verdict--${v.cls}">上次（${escapeHtml(v.when)}）：${escapeHtml(v.text)}</span>
        ${v.bad.length ? `<ul class="sys-bad">${v.bad.map((c) => `<li title="${escapeHtml(c.name)}"><b>${escapeHtml(checkName(c.name))}</b>${c.note ? `：${escapeHtml(String(c.note).slice(0, 160))}` : ""}</li>`).join("")}</ul>` : ""}`;
    }
    const healthHost = el.querySelector("#sys-health-host");
    if (healthHost) {
      healthHost.innerHTML = renderHealthMatrix(doctorVerdict);
      bindRunButtons(healthHost);
    }
  } catch {
    const healthHost = el.querySelector("#sys-health-host");
    if (healthHost) {
      healthHost.innerHTML = renderHealthMatrix(null);
      bindRunButtons(healthHost);
    }
  }
}
