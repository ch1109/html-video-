/**
 * S15「运行环境」（高级功能）：排查问题时才用——检查运行环境、系统自测、后台任务日志。
 * 运行分析、意见归类统计仍在「作品管理」「完整审片台」里（原页面保留）。
 */
import { escapeHtml } from "./api.js";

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
            <div><b>${escapeHtml(name)}</b><p>${escapeHtml(desc)}</p></div>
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
}
