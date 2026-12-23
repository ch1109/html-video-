/**
 * S15 用语表：用户看得到的状态、步骤、版本、检查项说法都从这里取（唯一来源）。
 * 规则：默认页面不出现开发代号、英文命令、引擎名、文件路径；代号只放进 title 悬停提示与高级功能页面。
 */

/** v002 → 第 2 版；取不到编号原样返回。 */
export function ver(v) {
  const m = /^v0*(\d+)$/i.exec(String(v || ""));
  return m ? `第 ${Number(m[1])} 版` : String(v || "");
}

export function verNum(v) {
  const m = /^v0*(\d+)$/i.exec(String(v || ""));
  return m ? Number(m[1]) : null;
}

export function verLatest(v, latest) {
  return v && v === latest ? `${ver(v)}（最新）` : ver(v);
}

export function aspectName(w, h) {
  const W = Number(w) || 0;
  const H = Number(h) || 0;
  if (!W || !H) return "";
  if (W === H) return "方形 1:1";
  if (W > H) return Math.abs(W / H - 16 / 9) < 0.02 ? "横屏 16:9" : `横屏 ${W}×${H}`;
  if (Math.abs(H / W - 16 / 9) < 0.02) return "竖屏 9:16";
  if (Math.abs(H / W - 5 / 4) < 0.02) return "竖版 4:5";
  return `竖屏 ${W}×${H}`;
}

export function durText(sec) {
  const n = Number(sec);
  if (!n || Number.isNaN(n)) return "";
  if (n < 90) return `${Math.round(n)} 秒`;
  const m = Math.floor(n / 60);
  const s = Math.round(n % 60);
  return s ? `${m} 分 ${s} 秒` : `${m} 分钟`;
}

/** S16 用了多久：不到 1 分钟 / 12 分钟 / 3 小时 27 分钟。 */
export function spanText(sec) {
  const n = Number(sec);
  if (sec == null || Number.isNaN(n)) return "";
  if (n < 60) return "不到 1 分钟";
  const m = Math.round(n / 60);
  if (m < 60) return `${m} 分钟`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} 小时 ${m % 60} 分钟` : `${h} 小时`;
}

/** S16 生成视频用时：90 秒以内按秒说。 */
export function renderSpanText(sec) {
  const n = Number(sec);
  if (!n || Number.isNaN(n)) return "";
  return n < 90 ? `${Math.max(1, Math.round(n))} 秒` : spanText(n);
}

/** S16 生成视频还要多久：取整到 5 秒，超过 90 秒按分钟。 */
export function etaText(sec) {
  const n = Number(sec);
  if (sec == null || Number.isNaN(n)) return "";
  if (n < 90) return `大约还要 ${Math.max(5, Math.round(n / 5) * 5)} 秒`;
  return `大约还要 ${Math.round(n / 60)} 分钟`;
}

/** S16 一段用时：「用了 12 分钟，其中生成视频 40 秒」。 */
export function timingText(t) {
  if (!t || t.sec == null) return "";
  const r = renderSpanText(t.renderSec);
  const span = spanText(t.sec);
  return `用了${/^\d/.test(span) ? " " : ""}${span}${r ? `，其中生成视频 ${r}` : ""}`;
}

/** 0:12.0 形式的时间（不带帧号）。 */
export function clock(sec) {
  const t = Math.max(0, Number(sec) || 0);
  const tenths = Math.round(t * 10);
  const m = Math.floor(tenths / 600);
  const s = ((tenths % 600) / 10).toFixed(1).padStart(4, "0");
  return `${m}:${s}`;
}

export function whenText(iso) {
  const d = new Date(String(iso || ""));
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const sameDay = d.toDateString() === now.toDateString();
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (sameDay) return `今天 ${hm}`;
  if (d.toDateString() === y.toDateString()) return `昨天 ${hm}`;
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${hm}`;
}

/** 风格中文名：取 displayName，取不到写「自定风格」，不显示编号。 */
export function styleName(ref, styles = []) {
  if (!ref) return "";
  const id = String(ref).split("@")[0];
  const hit = (styles || []).find((s) => s.ref === ref || s.id === id);
  return hit?.displayName || "自定风格";
}

/** 幕编号 SC02 → 「第 2 幕」；认不出的原样返回。 */
export function sceneName(id) {
  const m = /^SC0*(\d+)$/i.exec(String(id || ""));
  return m ? `第 ${m[1]} 幕` : String(id || "");
}

export const STAGES = ["记下任务", "写分镜", "做画面", "自动检查", "生成视频", "等你看", "验收"];

const PROJECT_STATE = {
  created: ["制作中", "making"], preflight: ["制作中", "making"], timing_ready: ["制作中", "making"],
  planned: ["制作中", "making"], assets_ready: ["制作中", "making"], implemented: ["制作中", "making"],
  previewed: ["制作中", "making"], assembled: ["制作中", "making"],
  checked: ["最后检查", "making"], rendered: ["最后检查", "making"],
  awaiting_review: ["做好了，等你看", "review"], needs_review: ["制作中", "making"],
  revising: ["已提交，等待返修", "making"], approved: ["已完成", "done"],
  blocked: ["卡住了", "stuck"], failed: ["卡住了", "stuck"],
};

/** 项目状态 → [大白话, 色调 making|review|confirm|done|stuck]。 */
export function projectState(p) {
  if (p?.fixedFeedbackCount) return [`改好了 ${p.fixedFeedbackCount} 处，等你确认`, "confirm"];
  if (p?.inProgressFeedbackCount && p.status !== "approved") return ["AI 修改中", "making"];
  if (p?.sentFeedbackCount && p.status !== "approved") return ["已提交，等待返修", "making"];
  return PROJECT_STATE[p?.status] || ["制作中", "making"];
}

const TASK_STATE = {
  queued: ["等 Agent 开工", "making"], in_progress: ["制作中", "making"], delivered: ["做好了，等你看", "review"],
  accepted: ["已验收", "done"], rejected: ["已退回，等 Agent 重做", "making"], cancelled: ["已取消", "idle"],
};

export function taskState(t) {
  // 交付后你又提了意见：轮到 Agent，不再显示「等你看」
  if (t?.status === "delivered" && t.progress?.waitingFor === "agent") {
    return [t.progress.inProgressFeedbackCount ? "AI 修改中" : "已提交，等待返修", "making"];
  }
  return TASK_STATE[t?.status] || ["制作中", "making"];
}

/** 意见状态。草稿（draft）是「草稿 · 待提交」。 */
export function fbState(fb) {
  if (fb?.draft) return ["草稿 · 待提交", "draft"];
  return ({
    open: ["已提交，等待接手", "sent"], reopened: ["退回重改", "sent"], in_progress: ["AI 修改中", "sent"],
    fixed: ["改好了，等你确认", "confirm"], verified: ["已确认", "done"], ignored: ["不改了", "idle"],
  })[fb?.status] || ["已提交，等待接手", "sent"];
}

const JOB = {
  render: "生成视频", check: "自动检查", plan: "重新排时间", assemble: "按模板生成画面", revise: "开始修改",
  doctor: "检查运行环境", min_regression: "系统自测", sync_registry: "整理素材目录", export_static_review: "导出离线看片页",
  html_package: "生成网页版", edit_variant: "另存无字幕或无配音版", first_cut: "做首版", agent_revise: "Agent 修改", snapshot: "截关键画面",
  open_engine_studio: "打开制作工具", open_hf_studio: "打开制作工具", draft_render: "单镜草稿",
};

export function jobName(action) {
  return JOB[action] || "后台处理";
}

/** 不能验收的原因（qc_explain 的 stale / missing）→ 大白话；原文是工程说明，只放在悬停提示里。 */
const BLOCKER = {
  OUTPUT_CHECK_MISSING: "最新一版还没做自动检查",
  NO_EXPORT: "还没有生成视频",
  STALE_CHECK: "画面改过之后还没重新检查",
  ARTIFACT_MISSING: "缺少一个需要的文件",
  GATE_NOT_PASSED: "有一项素材没通过检查",
  CHECK_NOT_RUN: "有一项必要的检查没跑完，请重新检查",
};
export function blockerSentence(b) {
  return BLOCKER[b?.code] || "有一项检查没通过";
}

/** 自动检查项 → 一句问题 + 一句说明（数据仍来自 qc_explain）。 */
export function qcSentence(it) {
  const raw = it?.raw;
  const n = (x) => Number(x || 0).toFixed(1).replace(/\.0$/, "");
  switch (it?.name) {
    case "edge-silence": {
      const head = Number(raw?.headSec || 0);
      const tail = Number(raw?.tailSec || 0);
      const parts = [];
      if (head > 1.0) parts.push(`开头有 ${n(head)} 秒没有声音`);
      if (tail > 1.5) parts.push(`结尾有 ${n(tail)} 秒没有声音`);
      return [parts.join("，") || "开头或结尾没有声音的时间偏长",
        "一般建议开头不超过 1 秒、结尾不超过 1.5 秒。如果是故意留给观众看结论的落版画面，可以不管。"];
    }
    case "first-frame":
      // 新看片页没有快捷键 C，指到「更多看片工具」里的按钮
      return ["第一帧几乎全黑", `平台用第一帧当预览时会是黑的。${!it.hint ? ""
        : /按 ?C/.test(it.hint) ? "可以在「更多看片工具」里把好看的一帧设成封面。"
          : it.hint.replace(/v0*(\d+)/g, "第 $1 版")}`];
    case "frame-events":
      if (it.state === "fail") return ["有缺帧或重复的画面", "播放时会跳一下，需要重新生成。"];
      return [`画面有 ${it.jumps?.length || 1} 处请你看一下`, "检查到画面停住、变黑或缺了几帧。如果是故意停留，可以不管。"];
    case "audio-events":
      if (it.state === "fail") return ["有破音的位置", "音量顶到了上限。"];
      return [`声音有 ${it.jumps?.length || 1} 处请你听一下`, "音量或波形突然变了。每处从前 1 秒开始播。"];
    case "static-run":
      return [`有 ${n(raw?.sec)} 秒画面不动`, "确认是不是故意停在这里（比如结尾落版）。"];
    case "blank-run":
      return ["有一段画面几乎是空的", "多半出现在转场或片头片尾，确认是不是故意的。"];
    case "silence":
      return ["中间有一段没有声音", "片中超过 1 秒的静音，确认是不是故意留白。"];
    case "loudness":
      return ["整体音量偏大或偏小", "和平台常用的音量标准有差距，Agent 可以统一调整。"];
    case "clipping":
      return ["声音有爆音", "音量顶到上限会破音。"];
    case "contrast":
    case "contrast-steady":
      return ["有文字和背景太接近，可能看不清", "建议看一下对应画面的文字是否清楚。"];
    case "omits-edit":
      return ["这一版不含人工剪辑", "它由制作引擎直接生成，剪辑台里的修改没有合进来。要保留剪辑，请从剪辑台导出。"];
    case "brand-safe-area":
      return ["有内容压到了画面边缘", "平台按钮或字幕可能会挡住它。"];
    default:
      return [it?.title || "需要你看一下", it?.meaning || it?.text || ""];
  }
}

/** 申报的改动区间与逐帧对比是否对得上。对比只作佐证，不替用户下结论。返回 [一句话, 是否需要留意]。 */
export function changeEvidence(change, report) {
  const hits = (r) => Number(r.startSec) < change.endSec && Number(r.endSec) > change.startSec;
  const video = report?.state !== "unknown" && Number(report?.frames) > 0;
  const heard = [...(report?.audio?.ranges || []), ...(report?.speech?.ranges || [])].some(hits);
  if (!video && !heard) return ["两版没法逐帧比，请自己对照。", true];
  if (video && report.changedFrames / report.frames >= 0.9) return ["整片都有细微变化，无法单独指出其他改动。", false];
  if (!heard && !(report.ranges || []).some(hits)) return ["这一段没有测到变化，请留意。", true];
  const others = (report.affectedShots || []).filter((s) => !hits(s)).map((s) => s.title || "").filter(Boolean);
  const count = (report.affectedShots || []).filter((s) => !hits(s)).length;
  if (count) return [`这一段测到了变化。另外还有 ${count} 个镜头也变了${others.length ? `：${others.slice(0, 3).join("、")}${count > 3 ? "等" : ""}` : ""}。`, true];
  if (!report.shotsMatched && (report.ranges || []).some((r) => !hits(r))) return ["这一段测到了变化，别处也有变化。", true];
  return ["这一段测到了变化，其他地方没测到。", false];
}

/** 没检查的项 → 一句说明。没检查不等于没问题。 */
export function untestedSentence(it) {
  return it?.name === "blank-run" ? "空画面：这部作品没登记底色，机器判断不了" : `${it?.title || "有一项"}：没有跑完，可以重新检查`;
}

/** 版本名后的提示：引擎直接出片时不含剪辑台里的修改。 */
export const editNote = (e) => (e?.omitsEdit ? "（不含人工剪辑）" : "");

/** 术语扫描（测试与开发期自检共用）：默认页面里不该出现的开发代号、命令、引擎名、路径。 */
export const CODE_RE = /\b(S\d{1,2}(-T\d+)?|AT-\d+|L[1-5]|STYLE-\d{3}|SC\d{2}|F\d{4}|v\d{3}|html-director|remotion|hyperframes|plan|assemble|revise|render|doctor|check|json)\b|projects\/|\.json\b|@\d+\.\d+\.\d+/i;

/** 老任务里由 Agent 写入的版本和风格代号。用户原文和已存记录保持不变。 */
export function deliveryText(text) {
  return String(text || "").replace(/\bSTYLE-\d{3}(?:@\d+\.\d+\.\d+)?\s*/gi, "")
    .replace(/\bv\d{3,}\b/gi, (v) => ver(v)).replace(/\bSC\d{2,}\b/g, (id) => sceneName(id));
}
