/** 作品的「需求与脚本」：顶部导演制片规格带 + 限宽 ≤720px 编辑阅读列 + 重复脚本原话智能折叠。 */
import { api, escapeHtml as esc, getEngines } from "./api.js";
import { userText } from "./ui.js";
import { aspectName, durText, styleName, whenText } from "./words.js";

const VOICE = { placeholder: "电脑合成的占位配音", "user-audio": "你提供的录音", none: "不要配音" };

/** 判断交代原话与脚本正文是否高度重合（避免 298 字脚本左右照印两遍）。 */
function isNearDuplicate(a, b) {
  const norm = (s) => String(s || "").replace(/[\s\p{P}]+/gu, "").toLowerCase();
  const na = norm(a);
  const nb = norm(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const shorter = na.length <= nb.length ? na : nb;
  const longer = na.length <= nb.length ? nb : na;
  if (shorter.length >= 20 && longer.includes(shorter)) return true;
  // 滑动 6-gram 重合度检测
  if (shorter.length >= 24) {
    let hits = 0;
    const total = Math.max(1, Math.floor((shorter.length - 6) / 4));
    for (let i = 0; i < shorter.length - 6; i += 4) {
      if (longer.includes(shorter.slice(i, i + 6))) hits++;
    }
    return hits / total >= 0.72;
  }
  return false;
}

export async function renderBriefView(el, ctx, seq = ctx.renderSeq) {
  const pid = ctx.state.activeProjectId;
  const [detail, { tasks = [] }, { styles = [] }, map, engRes] = await Promise.all([
    api.getProject(pid),
    api.listTasks().catch(() => ({})),
    api.listStyles().catch(() => ({})),
    api.getTimeline(pid).catch(() => null),
    getEngines().catch(() => ({ engines: [] })),
  ]);
  if (seq !== ctx.renderSeq) return;
  const proj = detail.project || {};
  const p = ctx.state.projectsCache.find((x) => x.projectId === pid);
  const task = tasks.filter((t) => t.projectId === pid).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
  const script = String(detail.script || "").trim() || (map?.sentences || []).map((s) => s.text).filter(Boolean).join("\n");
  const size = proj.delivery || {};
  const sec = task?.projectView?.durationSec || map?.durationSec;
  const engineLabel = (engRes.engines || []).find((e) => e.id === proj.engine)?.label || (proj.engine === "html-director" ? "导演精排" : "");
  const voiceLabel = detail.audioInput?.source === "tts-local"
    ? "AI 配音"
    : detail.audioInput?.source === "uploaded"
      ? "真人录音"
      : VOICE[task?.voice] || (size.audio === "none" ? "无配音" : "");

  const specs = [
    ["画幅", aspectName(size.width, size.height) || "未指定"],
    ["时长", sec ? durText(sec) : task?.delivery?.targetSec ? `约 ${durText(task.delivery.targetSec)}` : "待定"],
    ["配音", voiceLabel || "待定"],
    ["制作方式", engineLabel || "标准制作"],
    ["风格", styleName(proj.styleRef, styles) || "独立风格"],
    task?.purpose ? ["用途", task.purpose] : null,
  ].filter(Boolean);

  const files = task?.materials || [];
  const plan = task?.plan;
  const rawBrief = String(task?.brief || p?.notes || "").trim();
  const duplicated = Boolean(rawBrief && script && isNearDuplicate(rawBrief, script));
  const extraNotes = String(task?.notes || "").trim();
  const refNote = String(task?.style?.reference || "").trim();

  el.innerHTML = `
    <div class="page-wide brief-page">
      <!-- 顶部导演制片规格带（首屏零滚动即可核对画幅/时长/配音/制作方式） -->
      <section class="brief-spec-strip" aria-label="制片规格">
        <div class="brief-spec-items">
          ${specs.map(([k, v]) => `
            <div class="brief-spec-cell">
              <span class="brief-spec-k">${esc(k)}</span>
              <span class="brief-spec-v">${userText(v)}</span>
            </div>`).join("")}
        </div>
        <div class="brief-spec-acts">
          <a class="btn btn-sm" href="#storyboard/${encodeURIComponent(pid)}?step=script">${script ? "编辑脚本" : "撰写脚本"}</a>
          ${task ? `<a class="btn btn-sm btn-ghost" href="#tasks?focus=${encodeURIComponent(task.id)}">制作进度</a>` : ""}
        </div>
      </section>

      <!-- 正文舒适阅读列（严格限宽 <= 720px） -->
      <div class="brief-reading-col">
        ${plan ? `<section class="brief-section" id="brief-plan">
          <div class="brief-sec-head">
            <h2>创作方案</h2>
            <small>Agent 写于 ${esc(whenText(plan.at))}</small>
          </div>
          ${[["怎么理解这条片", plan.understanding], ["准备怎么做", plan.approach], ["还没定的", plan.open]].filter(([, v]) => v)
            .map(([k, v]) => `<div class="brief-plan-item"><h3 class="mini-h">${k}</h3>${userText(v, "p", "brief-text")}</div>`).join("")}
          <p class="wz-muted">想调整方向，直接在对话里告诉 Agent。</p>
        </section>` : ""}

        <section class="brief-section brief-script">
          <div class="brief-sec-head">
            <h2>口播脚本</h2>
            ${script ? `<span class="brief-char-count mono">${script.replace(/\s+/g, "").length} 字</span>` : ""}
          </div>
          ${script ? `<div class="brief-text brief-script-body">${esc(script)}</div>` : '<p class="empty-note">这部作品没有口播稿。</p>'}
        </section>

        <section class="brief-section brief-meta-sec">
          ${duplicated ? `
            <details class="brief-orig-fold">
              <summary>查看原始对话交代（内容与上方脚本一致，已自动折叠避免重复）</summary>
              <div class="brief-orig-body">${userText(rawBrief, "p", "brief-text")}</div>
            </details>` : `
            <div class="brief-sec-head"><h2>原始交代</h2></div>
            ${rawBrief ? userText(rawBrief, "p", "brief-text") : '<p class="wz-muted">没有记下原话。</p>'}`}
          ${extraNotes ? `<div class="brief-sub-note"><span class="mini-h">补充说明</span>${userText(extraNotes, "p", "wz-muted")}</div>` : ""}
          ${refNote ? `<div class="brief-sub-note"><span class="mini-h">参考说明</span>${userText(refNote, "p", "wz-muted")}</div>` : ""}
          ${files.length ? `
            <div class="brief-sub-note">
              <span class="mini-h">随单素材（${files.length}）</span>
              <ul class="brief-file-list">${files.map((f) => `<li class="mono">${esc(String(f.name || f.path || f).split("/").pop())}</li>`).join("")}</ul>
            </div>` : ""}
        </section>
      </div>
    </div>`;
}
