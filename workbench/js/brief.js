/** 作品的「需求与脚本」：左边脚本正文，右边需求摘要。 */
import { api, escapeHtml as esc } from "./api.js";
import { userText } from "./ui.js";
import { aspectName, durText, styleName, whenText } from "./words.js";

const VOICE = { placeholder: "电脑合成的占位配音", "user-audio": "你提供的录音", none: "不要配音" };

export async function renderBriefView(el, ctx, seq = ctx.renderSeq) {
  const pid = ctx.state.activeProjectId;
  const [detail, { tasks = [] }, { styles = [] }, map] = await Promise.all([
    api.getProject(pid), api.listTasks().catch(() => ({})), api.listStyles().catch(() => ({})), api.getTimeline(pid).catch(() => null)]);
  if (seq !== ctx.renderSeq) return;
  const proj = detail.project || {};
  const p = ctx.state.projectsCache.find((x) => x.projectId === pid);
  const task = tasks.filter((t) => t.projectId === pid).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
  const script = String(detail.script || "").trim() || (map?.sentences || []).map((s) => s.text).filter(Boolean).join("\n");
  const size = proj.delivery || {};
  const sec = task?.projectView?.durationSec || map?.durationSec;
  const facts = [
    ["用途", task?.purpose],
    ["画幅", aspectName(size.width, size.height)],
    ["时长", sec ? durText(sec) : task?.delivery?.targetSec ? `约 ${durText(task.delivery.targetSec)}` : ""],
    ["配音", detail.audioInput?.source === "tts-local" ? "AI 配音" : detail.audioInput?.source === "uploaded" ? "真人录音" : VOICE[task?.voice]],
    ["风格", styleName(proj.styleRef, styles) || "这部作品自己的风格"],
    ["参考", task?.style?.reference],
  ].filter(([, v]) => v);
  const files = task?.materials || [];
  const plan = task?.plan;
  el.innerHTML = `
    <div class="page-wide brief-page">
      ${plan ? `<section class="panel brief-plan" id="brief-plan">
        <div class="studio-line"><h2>创作方案</h2><small>Agent 写于 ${esc(whenText(plan.at))}</small></div>
        ${[["怎么理解这条片", plan.understanding], ["准备怎么做", plan.approach], ["还没定的", plan.open]].filter(([, v]) => v)
          .map(([k, v]) => `<h3 class="mini-h">${k}</h3>${userText(v, "p", "brief-text")}`).join("")}
        <p class="wz-muted">想改方向，直接在对话里告诉 Agent。</p>
      </section>` : ""}
      <section class="panel brief-script">
        <div class="studio-line"><h2>脚本</h2><a class="btn btn-sm" href="#storyboard/${encodeURIComponent(pid)}?step=script">${script ? "去改脚本" : "去写脚本"}</a></div>
        ${script ? `<p class="brief-text">${esc(script)}</p>` : '<p class="empty-note">这部作品没有口播稿。</p>'}
      </section>
      <aside class="panel">
        <h2 class="wz-h">你交代的</h2>
        ${task?.brief || p?.notes ? userText(task?.brief || p.notes, "p", "brief-text") : '<p class="wz-muted">没有记下原话。</p>'}
        ${task?.notes ? userText(task.notes, "p", "wz-muted") : ""}
        <dl class="brief-facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${userText(v)}</dd>`).join("")}
          ${files.length ? `<dt>素材</dt><dd>${files.map((f) => esc(String(f.name || f.path || f).split("/").pop())).join("<br>")}</dd>` : ""}</dl>
        ${task ? `<a class="btn btn-sm" href="#tasks?focus=${encodeURIComponent(task.id)}">看制作进度</a>` : ""}
      </aside>
    </div>`;
}
