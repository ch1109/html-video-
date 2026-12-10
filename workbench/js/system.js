/**
 * S15「运行环境」（高级功能）：排查问题时才用——检查运行环境、系统自测、后台任务日志。
 * 运行分析、意见归类统计仍在「作品管理」「完整审片台」里（原页面保留）。
 */
import { api, escapeHtml } from "./api.js";

// 自检项的界面名（原名放悬停提示）
const CHECK_NAMES = {
  node: "Node.js", ffmpeg: "视频处理（ffmpeg）", ffprobe: "视频信息读取（ffprobe）", python: "Python",
  hyperframes: "HyperFrames 渲染器", chrome: "无头浏览器", "hf-telemetry": "关闭 HyperFrames 数据上报",
  remotion: "Remotion 渲染器", "remotion-browser": "Remotion 用的浏览器", mcp: "Agent 接口（MCP）",
  "align:funasr": "中文口播识别（FunASR）", "align:whisperx": "多语种口播识别（WhisperX）", "align:whisper-cli": "口播转写（whisper）",
};
const checkName = (n) => CHECK_NAMES[n] || (String(n).startsWith("font:") ? "字体文件" : n);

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

/** 一条任务的结论：一句话 + 不正常的项。 */
function verdict(job) {
  if (!job) return null;
  const when = (job.finishedAt || job.startedAt || "").replace("T", " ").slice(5, 16);
  if (job.status === "running") return { cls: "run", text: "正在运行…", when, bad: [] };
  const out = lastJson(job.logs);
  const checks = (out?.checks || []).map((c) => ({ name: c.name, ok: c.ok ?? c.state === "pass", note: c.detail || c.value || "" }));
  const bad = checks.filter((c) => !c.ok);
  if (job.status === "failed" && !checks.length) {
    return { cls: "bad", text: `没跑完：${job.failure?.message || "详情见后台任务日志"}`, when, bad: [] };
  }
  if (!checks.length) return { cls: job.status === "failed" ? "bad" : "ok", text: job.status === "failed" ? "没成功，详情见后台任务日志" : "已完成", when, bad: [] };
  return bad.length
    ? { cls: "bad", text: `${checks.length} 项里有 ${bad.length} 项不正常`, when, bad }
    : { cls: "ok", text: `全部正常（${checks.length} 项）`, when, bad: [] };
}

const ITEMS = [
  ["doctor", "检查运行环境", "看看电脑上需要的软件（浏览器、ffmpeg、Python 依赖、字体等）是否齐全。约 1 分钟。", "doctor"],
  ["min_regression", "跑一遍系统自测", "用几条标准样例把整条流程跑一遍，只在系统出问题时用。要几分钟。", "最小回归集 AT-11/12/30"],
  ["sync_registry", "重新整理目录", "重新扫描风格、镜头模板和素材目录。新增了文件但页面上没出现时用。", "sync_registry"],
];

export async function renderSystemView(el, ctx) {
  el.innerHTML = `
    <div class="page-narrow">
      <header class="page-head">
        <h2 class="page-h">运行环境</h2>
        <p class="page-lede">排查问题时才用。日常看进度、看片、验收都不需要来这里。</p>
      </header>
      <section class="sys-list">
        ${ITEMS.map(([action, name, desc, code]) => `
          <div class="sys-row">
            <div><b>${escapeHtml(name)}</b><p>${escapeHtml(desc)}</p><div class="sys-result" data-result="${action}" aria-live="polite"></div></div>
            <button class="btn" type="button" data-run="${action}" title="${escapeHtml(code)}">开始</button>
          </div>`).join("")}
        <div class="sys-row">
          <div><b>后台任务日志</b><p>正在跑和最近跑过的任务，以及每个任务的完整输出。</p></div>
          <button class="btn" type="button" id="sys-jobs">打开</button>
        </div>
        <div class="sys-row">
          <div><b>运行分析、复制项目、新建空白项目</b><p>在「作品管理」里。</p></div>
          <button class="btn" type="button" id="sys-projects">去作品管理</button>
        </div>
      </section>
    </div>`;
  el.querySelectorAll("[data-run]").forEach((b) => b.addEventListener("click", () => {
    document.body.classList.add("show-jobs");
    ctx.jobs.trigger(b.dataset.run).then(() => ctx.jobs.setOpen(true)).catch(() => {});
  }));
  el.querySelector("#sys-jobs").addEventListener("click", () => {
    document.body.classList.add("show-jobs");
    ctx.jobs.setOpen(true);
  });
  el.querySelector("#sys-projects").addEventListener("click", () => ctx.navigate("projects"));

  // 每项显示最近一次结果；任务结束时整页会重绘（app.js onJobCompleted），这里跟着刷新
  try {
    const list = (await api.listJobs()).jobs || [];
    for (const [action] of ITEMS) {
      const last = list.find((j) => j.action === action);
      const box = el.querySelector(`[data-result="${action}"]`);
      if (!last || !box) continue;
      const full = last.status === "running" ? last : ((await api.getJob(last.id)).job || last);
      const v = verdict(full);
      if (!v) continue;
      box.innerHTML = `<span class="sys-verdict sys-verdict--${v.cls}">上次（${escapeHtml(v.when)}）：${escapeHtml(v.text)}</span>
        ${v.bad.length ? `<ul class="sys-bad">${v.bad.map((c) => `<li title="${escapeHtml(c.name)}"><b>${escapeHtml(checkName(c.name))}</b>${c.note ? `：${escapeHtml(String(c.note).slice(0, 160))}` : ""}</li>`).join("")}</ul>` : ""}`;
    }
  } catch {
    // 读不到历史任务不影响按钮使用
  }
}
