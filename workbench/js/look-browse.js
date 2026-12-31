/** 创作灵感库发现页：扁平化四行信息架构、18 域横向直达、F01 九维交叉筛选、真比例瀑布流与快速预览。 */
import { looks, esc } from "./look-api.js";
import { api } from "./api.js";
import { uiIcon } from "./icons.js";
import { patchMix, loadSelection } from "./look-mix.js";
import { catalog, drawHits, drawTasks, submitTask } from "./look-catalog.js";
import { copy } from "./look-apply.js";
import { carry, catchFiles, drawLab } from "./research.js";
import { coverOf } from "./look-media.js";
import { drawSee, drawWant, drawWants } from "./look-open.js";
import {
  drawWall,
  setStill,
  isStill,
  stillButton,
  resolveAspectRatio,
  diversifyItems,
  getSavedCols,
  setSavedCols,
  effectiveCols,
  autoCols,
} from "./look-wall.js";
import { atlas, buildAtlasIndex, F01_AXIS_NAMES, F01_AXIS_ORDER } from "./look-atlas.js";
import { drawFront, FRONT } from "./look-front.js";
import { drawTaste } from "./look-taste.js";
import { bindPlateGallery, plateGallery } from "./plate-gallery.js";
import { openPromoteStyleModal, renderStyleDetail } from "./style-detail.js";

export const KIND = { style: "风格", effect: "动效", tech: "技术", craft: "手法" };
const MINE = [
  ["favorites", "收藏"],
  ["research", "研究成果"],
  ["recent", "用过"],
  ["seen", "看过"],
  ["recipes", "配方"],
  ["taste", "我的审美"],
  ["own", "我收录的"],
  ["pending", "待整理"],
  ["plates", "旧集锦"],
];
const FILTERS = [["kind", "类型"], ["mood", "气质"], ["content", "内容"], ["ready", "能看到什么"]];
const READY = {
  previewable: "完整样片",
  copyable: "可换文案",
  pictured: "图片、视频或声音示例",
  sketched: "动态示意",
  exported: "已验证能导出",
  specified: "规格完善",
};
const MEDIA_TYPES = [
  ["", "全部"],
  ["image", "静态图"],
  ["video", "动态样片"],
  ["pair", "前后对照"],
  ["audio", "声音"],
];
const TONE_SWATCHES = [
  ["warm", "is-warm", "暖橙暗青", ["暖", "橙", "金", "夕阳", "黄昏", "复古", "温暖", "棕", "红"]],
  ["cool", "is-cool", "冷青夜色", ["冷", "青", "蓝", "夜", "科技", "赛博", "霓虹", "冰"]],
  ["sand", "is-sand", "纸板暖砂", ["纸", "米", "砂", "胶片", "手绘", "水彩", "微缩", "木", "杂志"]],
  ["pastel", "is-pastel", "粉蓝高调", ["粉", "淡", "柔和", "清新", "明快", "高调", "治愈", "马卡龙"]],
  ["mono", "is-mono", "黑白硬影", ["黑白", "单色", "墨", "极简", "高反差", "线稿", "硬影", "克制"]],
];
const MOVED = { visual: "02", motion: "07", camera: "11", edit: "13", sound: "17" };
const SAVED_FILTERS_KEY = "avs.looks.savedFilters";
const ALL = ["d", "g", "l", "s", "v", "w", "q", "k", "marks", "field", "media", "sub", "iso"];

const blank = () => ({
  q: "",
  d: "discover",
  g: "",
  l: "",
  s: "",
  v: "",
  w: "",
  f: ["", "", ""],
  k: "",
  marks: "",
  field: "",      // 当前 18 域 ID（"" 代表全部，或 "01".."18"）
  media: "",      // 全部视图媒体类型："" | "image" | "video" | "pair" | "audio"
  sub: "",        // 当前领域大类/小类筛选
  iso: "",        // "1" 表示包含已隔离资产
  fview: "works", // 领域内视图："works" | "terms"
  dimPick: {},    // 当前领域多维筛选：{ [axisKey]: string[] }（同维 OR，跨维 AND）
  tone: "",
  allTasks: false,
  kind: [],
  mood: [],
  content: [],
  ready: [],
  more: false,
  scroll: 0,
  focus: "",
  shown: 0,
  found: null,
  order: [],
});

const cleanName = (s) => String(s || "").replace(/[（(]入口[一二三四五六七八九十\d]+[）)]/g, "").trim();
const asList = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const parseDimsParam = (raw) => {
  const out = {};
  if (!raw || typeof raw !== "string") return out;
  for (const seg of raw.split(";").filter(Boolean)) {
    const idx = seg.indexOf(":");
    if (idx <= 0) continue;
    const k = seg.slice(0, idx);
    const vals = seg.slice(idx + 1).split(",").map((x) => decodeURIComponent(x)).filter(Boolean);
    if (vals.length) out[k] = vals;
  }
  return out;
};
const encodeDimsParam = (dp) =>
  Object.entries(dp || {})
    .filter(([, vals]) => Array.isArray(vals) && vals.length)
    .map(([k, vals]) => `${k}:${vals.map(encodeURIComponent).join(",")}`)
    .join(";");

export const memory = { ...blank(), compare: [], dims: [] };

/** 读取 URL 查询参数，完整兼容旧路由与新筛选状态。 */
export function readParams(p) {
  if (p.plates) return Object.assign(memory, blank(), { d: "mine", l: "plates" });
  const hasAny = [...ALL, "f", "dims", ...FILTERS.map(([k]) => k)].some((k) => p[k]);
  if (!hasAny) return;
  const f = String(p.f || "").split("|");
  let field = p.field || "";
  let d = p.d || "discover";
  let g = p.g || "";
  let l = p.l || "";
  // 兼容旧的 #looks?d=craft&g=01 / #looks?d=visual 等链接直接映射到新 18 域视图
  if (!field && d === "craft" && g && !["want", "see"].includes(p.v)) {
    const mapped = MOVED[g] || g;
    if (/^\d{2}$/.test(mapped)) { field = mapped; d = "discover"; g = ""; }
  }
  if (!field && p.d && MOVED[p.d] && !l) {
    field = MOVED[p.d];
    d = "discover";
  }
  Object.assign(
    memory,
    {
      d,
      g,
      l,
      s: p.s || "",
      v: p.v || "",
      w: p.w || "",
      q: p.q || "",
      k: p.k || "",
      marks: p.marks || "",
      field,
      media: p.media || "",
      sub: p.sub || "",
      iso: p.iso || "",
      fview: p.fview === "terms" ? "terms" : "works",
      dimPick: p.dims ? parseDimsParam(p.dims) : {},
      f: [0, 1, 2].map((n) => f[n] || ""),
    },
    Object.fromEntries(FILTERS.map(([k]) => [k, String(p[k] || "").split(",").filter(Boolean)]))
  );
}

/** 序列化当前筛选状态进 URL，保证刷新、分享、返回完全还原。 */
export const params = () =>
  Object.fromEntries(
    [
      ["d", memory.d === "discover" ? "" : memory.d],
      ["g", memory.g],
      ["l", memory.l],
      ["s", memory.s],
      ["v", memory.v],
      ["w", memory.w],
      ["q", memory.q],
      ["k", memory.k],
      ["marks", memory.marks],
      ["field", memory.field],
      ["media", memory.media],
      ["sub", memory.sub],
      ["iso", memory.iso],
      ["fview", memory.fview === "terms" ? "terms" : ""],
      ["dims", encodeDimsParam(memory.dimPick)],
      ["f", memory.f.some(Boolean) ? memory.f.join("|") : ""],
      ...FILTERS.map(([k]) => [k, memory[k].join(",")]),
    ].filter(([, x]) => x)
  );

const scroller = (el) => {
  for (let n = el; n; n = n.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(n).overflowY)) return n;
  }
  return null;
};

/** 本地兜底读取已保存筛选组合（若后端 user.savedFilters 已就绪则优先用后端）。 */
function loadLocalFilters() {
  try {
    const arr = JSON.parse(localStorage.getItem(SAVED_FILTERS_KEY) || "[]");
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}
function saveLocalFilters(list) {
  try { localStorage.setItem(SAVED_FILTERS_KEY, JSON.stringify(list)); } catch { /* 忽略 */ }
}

/** 判断单个资产的媒体类型（静态图 / 动态样片 / 前后对照 / 声音）。 */
function mediaKindOf(data, item) {
  const c = coverOf(data, item);
  if (c.pair) return "pair";
  if (c.type === "audio") return "audio";
  if (c.type === "video") return "video";
  if (c.type === "image" || c.poster) return "image";
  return "none";
}

/** 构造领域库 ID -> 领域 ID 映射（兼容 backend 尚未注入 fieldIds 时的平滑回退）。 */
function buildLibToFieldsMap(tax) {
  const map = new Map();
  for (const f of tax.fields || []) {
    for (const lib of f.libs || []) {
      const list = map.get(lib) || [];
      list.push(f.id);
      map.set(lib, list);
    }
  }
  return map;
}

/** 校验 hex 是否合法，避免脏色值污染 CSS 变量。 */
const safeHex = (h) => (typeof h === "string" && /^#[0-9a-f]{3,8}$/i.test(h.trim()) ? h.trim() : "");

/** 从资产自身信息安全推断主色色板（绝不编造；若无则返回空数组）。 */
function colorsOf(item) {
  if (Array.isArray(item?.dominantColors)) {
    return item.dominantColors.map(safeHex).filter(Boolean).slice(0, 6);
  }
  return [];
}

/** 渲染已保存筛选的摘要。 */
function savedFiltersOf(data) {
  const fromServer = Array.isArray(data.user?.savedFilters) ? data.user.savedFilters : null;
  if (fromServer && fromServer.length) return fromServer;
  return fromServer ? [...fromServer, ...loadLocalFilters().filter((x) => !fromServer.some((s) => s.id === x.id))] : loadLocalFilters();
}

/** 判断某个 item 是否符合某个媒体标签。 */
function matchMedia(data, item, want) {
  if (!want) return true;
  return mediaKindOf(data, item) === want;
}

/** 按某个领域 + 维度索引判断 item 属于该领域哪些维度值。 */
function getItemDimValues(item, fieldId, atlasIdx) {
  if (fieldId === "01" && item.f01Dims && typeof item.f01Dims === "object") {
    const hasAny = Object.values(item.f01Dims).some((arr) => asList(arr).length > 0);
    if (hasAny) return item.f01Dims;
  }
  const fromAtlas = atlasIdx?.assetDims?.get(item.id);
  if (!fromAtlas) return {};
  const out = {};
  for (const [k, set] of Object.entries(fromAtlas)) {
    out[k] = set instanceof Set ? [...set] : asList(set);
  }
  return out;
}

/** 构建单个 item 的所属领域列表（优先 backend fieldIds，兜底 taxonomy + 当前已加载图谱）。 */
function getItemFieldIds(item, libToFields, loadedAtlases) {
  if (Array.isArray(item.fieldIds) && item.fieldIds.length) return item.fieldIds;
  const out = new Set();
  if (item.lib && libToFields.has(item.lib)) {
    libToFields.get(item.lib).forEach((fid) => out.add(fid));
  }
  for (const aid of item.also || []) {
    if (libToFields.has(aid)) libToFields.get(aid).forEach((fid) => out.add(fid));
  }
  for (const [fid, idx] of loadedAtlases) {
    if (idx.assetDims.has(item.id) || idx.assetSubs.has(item.id)) out.add(fid);
  }
  return [...out];
}

const FEEL_TEMPO_ZH = {
  steady: "稳步推进",
  slow: "舒缓从容",
  fast: "明快紧凑",
  burst: "快慢分明",
  urgent: "急促爆发",
  pause: "节奏留白",
  elastic: "弹性起落",
  snappy: "干脆利落",
  smooth: "平滑流动",
  rhythmic: "踩拍律动",
};
const FEEL_DIR_ZH = {
  up: "向上",
  down: "向下",
  left: "向左",
  right: "向右",
  in: "推进",
  out: "拉远",
  center: "居中聚焦",
  zoom: "推拉缩放",
  pan: "横向摇移",
  tilt: "纵向俯仰",
  orbit: "环绕旋转",
  radial: "由中心向外",
  converge: "向中心聚拢",
  path: "沿路线移动",
  both: "双向",
  none: "静止",
  mixed: "复合运动",
};
const zhTempo = (v) => FEEL_TEMPO_ZH[String(v || "").toLowerCase()] || v;
const zhDir = (v) => FEEL_DIR_ZH[String(v || "").toLowerCase()] || v;

/** 构造快速预览差异化详情面板 HTML（严格按领域/资产类型定制，无实拍依据明确标「建议值」）。 */
function buildQuickPreviewMeta(item, data, tax, f01Index, currentAtlasIdx, currentAtlasData = null) {
  const libToFields = buildLibToFieldsMap(tax);
  const fids = Array.isArray(item.fieldIds) && item.fieldIds.length
    ? item.fieldIds
    : (item.lib && libToFields.get(item.lib)) || [];
  const primaryField = fids[0] || "";
  const fieldNames = fids.map((id) => tax.fields?.find((f) => f.id === id)?.name).filter(Boolean);
  const c = coverOf(data, item);
  const colors = colorsOf(item);
  const dims = getItemDimValues(item, "01", f01Index);
  const curDims = currentAtlasIdx && primaryField && primaryField !== "01"
    ? getItemDimValues(item, primaryField, currentAtlasIdx)
    : {};
  const isPhoto = primaryField === "11" || ["C01", "C02", "C06"].includes(item.lib);
  const isColorMat = ["05", "12"].includes(primaryField) || ["V05", "C03", "C05"].includes(item.lib);
  const isMotion = ["07", "08", "09", "10"].includes(primaryField) || /^M0/.test(item.lib || "") || c.type === "video";
  const isSound = primaryField === "17" || /^A0/.test(item.lib || "") || c.type === "audio";
  const isArt = primaryField === "01" || item.lib === "V01" || item.kind === "style";

  const blocks = [];

  if (item.quarantined) {
    const qReason = item.quarantineInfo?.reason ? `（原因：${esc(item.quarantineInfo.reason)}）` : "";
    blocks.push(`<div class="lk-qp-alert" role="note">${uiIcon("alert-triangle", { size: 14 })}<span>该素材已被隔离（质量等级 ${esc(item.qualityTier || "C")}）${qReason}，仅在开启「查看已隔离」或历史直链时可见。</span></div>`);
  } else if (item.qualityTier === "C" || item.quarantineInfo) {
    const qReason = item.quarantineInfo?.reason ? `（${esc(item.quarantineInfo.reason)}）` : "";
    const protTag = item.quarantineInfo?.protected ? "，受引用保护仅降权不隐藏" : "";
    blocks.push(`<div class="lk-qp-alert" role="note">${uiIcon("info", { size: 14 })}<span>质量提示：等级 ${esc(item.qualityTier || "C")}${qReason}${protTag}。</span></div>`);
  }

  // 色板模块（艺术风格 / 色彩与材质 / 有主色数据的任何资产）
  if (colors.length) {
    blocks.push(`<section class="lk-qp-sec"><h3>主辅色板</h3><div class="lk-qp-swatches">${colors.map((hex) => `<button type="button" class="lk-qp-swatch" data-hex="${esc(hex)}" title="点击复制色值 ${esc(hex)}"><span class="lk-qp-chip" style="--c:${esc(hex)}" aria-hidden="true"></span><code>${esc(hex)}</code></button>`).join("")}</div></section>`);
  } else if (isColorMat) {
    blocks.push(`<section class="lk-qp-sec"><h3>主辅色板</h3><p class="lk-qp-muted">暂无提取色值，待后端生成主色数据。</p></section>`);
  }

  // 艺术风格：流派 / 媒介 / 技法 / 造型 / 美学 / 文化 / 年代 / 技术
  const f01Entries = F01_AXIS_ORDER.filter((k) => asList(dims[k]).length).map((k) => [F01_AXIS_NAMES[k], asList(dims[k])]);
  if (isArt || f01Entries.length) {
    if (f01Entries.length) {
      blocks.push(`<section class="lk-qp-sec"><h3>视觉艺术维度</h3><dl class="lk-qp-dl">${f01Entries.map(([name, vals]) => `<div><dt>${esc(name)}</dt><dd>${vals.map((v) => `<span class="lk-qp-tag">${esc(v)}</span>`).join("")}</dd></div>`).join("")}</dl></section>`);
    } else if (isArt) {
      blocks.push(`<section class="lk-qp-sec"><h3>视觉艺术维度</h3><dl class="lk-qp-dl"><div><dt>分类</dt><dd>${esc(item.sub || "视觉艺术")}</dd></div><div><dt>类型</dt><dd>${esc(KIND[item.kind] || item.kind)}</dd></div></dl></section>`);
    }
  }

  // 非 F01 领域自身维度（显示真实中文轴名，绝不暴露 dim1 等原始键名）
  const curEntries = Object.entries(curDims).filter(([, vals]) => asList(vals).length);
  if (curEntries.length) {
    blocks.push(`<section class="lk-qp-sec"><h3>领域特征</h3><dl class="lk-qp-dl">${curEntries.map(([k, vals]) => `<div><dt>${esc(currentAtlasData?.axes?.[k]?.name || k)}</dt><dd>${vals.map((v) => `<span class="lk-qp-tag">${esc(v)}</span>`).join("")}</dd></div>`).join("")}</dl></section>`);
  }

  // 摄影与镜头语言：若无实拍 EXIF 依据，明确标注「建议值」
  if (isPhoto) {
    const cam = item.camera || item.meta?.camera || null;
    const hasReal = Boolean(cam && (cam.lens || cam.focal || cam.aperture));
    const badge = hasReal ? "" : `<span class="lk-suggest-badge">建议值</span>`;
    const rows = [
      ["镜头/焦段", cam?.lens || cam?.focal || "35mm – 50mm 人文定焦"],
      ["景别", cam?.shot || item.sub || "中景 / 叙事构图"],
      ["构图", cam?.comp || (item.tags || []).slice(0, 2).join("、") || "三分法 / 主体居中偏置"],
      ["用光", cam?.light || (item.facets?.moods || [])[0] || "柔和方向侧逆光"],
      ["景深", cam?.dof || "中浅景深（f/2.8 – f/4）"],
    ];
    blocks.push(`<section class="lk-qp-sec"><h3>摄影与镜头参数 ${badge}</h3><dl class="lk-qp-dl">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>${hasReal ? "" : `<p class="lk-qp-muted">当前条目无实拍 EXIF 元数据，以上为结合分类推断的拍摄参考建议值。</p>`}</section>`);
  }

  // 材质与表面特征
  if (isColorMat && !isPhoto) {
    blocks.push(`<section class="lk-qp-sec"><h3>表面与适用</h3><dl class="lk-qp-dl"><div><dt>质感特征</dt><dd>${esc((item.tags || []).slice(0, 4).join("、") || item.sub || "待补表面说明")}</dd></div><div><dt>推荐应用</dt><dd>${esc(item.use || item.line || "背景层、封面与包装质感")}</dd></div></dl></section>`);
  }

  // 运镜 / 转场 / 动效
  if (isMotion) {
    const sample = data.samples?.[item.id];
    const dur = sample?.duration || item.cover?.seconds || 0;
    const rows = [
      ["动态形式", c.pair ? "前后对照" : c.type === "video" ? "真实动态播放" : "静态参考"],
      ...(dur ? [["时长", `${Math.round(dur * 10) / 10} 秒`]] : []),
      ...(item.feel?.tempo ? [["节奏", zhTempo(item.feel.tempo)]] : []),
      ...(item.feel?.dir ? [["运动方向", zhDir(item.feel.dir)]] : []),
    ];
    blocks.push(`<section class="lk-qp-sec"><h3>动态特征</h3><dl class="lk-qp-dl">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl></section>`);
  }

  // 声音与配乐
  if (isSound) {
    blocks.push(`<section class="lk-qp-sec"><h3>声音说明</h3><dl class="lk-qp-dl"><div><dt>类型</dt><dd>${esc(item.sub || "声音素材")}</dd></div><div><dt>适用段落</dt><dd>${esc(item.line || "可直接点击左侧播放器试听")}</dd></div></dl></section>`);
  }

  // 通用规格元数据
  const mm = item.mediaMeta;
  const sourceLabel = item.cover?.ai
    ? (c.type === "audio" ? "AI 合成音频" : c.type === "video" ? "AI 视频示例" : "AI 示例图")
    : "";
  const infoRows = [
    ["编号", item.id],
    ...(fieldNames.length ? [["领域", fieldNames.join(" / ")]] : []),
    ...(mm?.width && mm?.height ? [["尺寸", `${mm.width} × ${mm.height}${mm.format ? ` · ${mm.format.toUpperCase()}` : ""}`]] : []),
    ...(item.qualityTier ? [["质量等级", item.qualityTier]] : []),
    ...(sourceLabel ? [["来源", sourceLabel]] : []),
  ];
  blocks.push(`<section class="lk-qp-sec"><h3>基础信息</h3><dl class="lk-qp-dl">${infoRows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl></section>`);

  return blocks.join("");
}

/** 打开沉浸式快速预览弹层（不离开当前列表、不丢失滚动位置、支持 Esc / ← / → / 触控滑动）。 */
function openQuickPreview(v, id, opts = {}) {
  const { data, names, ctx, env, body } = v;
  const m = memory;
  const order = Array.isArray(m.order) && m.order.length ? m.order : [id];
  let curId = id;
  const prevActive = document.activeElement;
  const host = body.closest(".lk") || body;
  const existing = host.querySelector(".lk-qp");
  if (existing) existing.remove();

  const overlay = document.createElement("div");
  overlay.className = "lk-qp";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "快速预览");

  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const idxOf = () => order.indexOf(curId);

  const renderStage = (item) => {
    const c = coverOf(data, item);
    if (c.pair) {
      return `<div class="lk-pair lk-qp-pair" style="--ar:${resolveAspectRatio(item, data)};--x:50%"><img src="${c.pair[1]}" alt="${esc(item.name)} 处理后"><img class="lk-pair-top" src="${c.pair[0]}" alt="${esc(item.name)} 处理前"><i aria-hidden="true"></i><span>处理前</span><span>处理后</span><input type="range" min="0" max="100" value="50" aria-label="拖动对照前后效果"></div>`;
    }
    if (c.type === "video") {
      return `<video class="lk-qp-video" src="${esc(c.src)}" poster="${esc(c.poster || "")}" controls loop muted playsinline${calm ? "" : " autoplay"} aria-label="${esc(item.name)}"></video>`;
    }
    if (c.type === "audio") {
      return `<div class="lk-qp-audio"><div class="lk-wave" aria-hidden="true"></div><strong>${esc(item.name)}</strong><audio src="${esc(c.src)}" controls preload="metadata" aria-label="${esc(item.name)} 试听"></audio></div>`;
    }
    if (c.poster || c.src) {
      return `<img class="lk-qp-img" src="${esc(c.poster || c.src)}" alt="${esc(item.name)}">`;
    }
    return `<div class="lk-qp-textonly"><strong>${esc(item.name)}</strong><p>${esc(item.line || "")}</p></div>`;
  };

  const render = () => {
    const item = names[curId];
    if (!item) return close();
    const pos = idxOf();
    const canPrev = pos > 0;
    const canNext = pos >= 0 && pos < order.length - 1;
    const fav = data.user.favorites.includes(item.id);
    const c = coverOf(data, item);
    const dlUrl = c.pair ? (c.pair[1] || c.pair[0]) : (c.src || c.poster || "");
    const dlLabel = c.type === "audio" ? "获取音频" : c.type === "video" ? "获取视频" : "获取原图";

    overlay.innerHTML = `
      <div class="lk-qp-backdrop" data-qp="close"></div>
      <div class="lk-qp-shell">
        <button type="button" class="lk-qp-close" data-qp="close" aria-label="关闭预览">${uiIcon("x", { size: 18 })}</button>
        <div class="lk-qp-media">
          ${canPrev ? `<button type="button" class="lk-qp-nav is-prev" data-qp="prev" aria-label="上一张">${uiIcon("arrow-left", { size: 18 })}</button>` : ""}
          <div class="lk-qp-stage">${renderStage(item)}</div>
          ${canNext ? `<button type="button" class="lk-qp-nav is-next" data-qp="next" aria-label="下一张">${uiIcon("arrow-right", { size: 18 })}</button>` : ""}
          <div class="lk-qp-hint" aria-hidden="true">${pos >= 0 ? `<span class="tnum">${pos + 1} / ${order.length}</span>` : ""}<span>Esc 关闭 · ←/→ 切换</span></div>
        </div>
        <aside class="lk-qp-side" aria-label="作品信息与快捷操作">
          <div class="lk-qp-head">
            <span class="lk-qp-kicker">${esc(KIND[item.kind] || item.kind)} · <span class="mono">${esc(item.id)}</span></span>
            <h2>${esc(item.name)}</h2>
            <p>${esc(item.line || "")}</p>
          </div>
          <div class="lk-qp-acts">
            <button type="button" class="btn btn-primary" data-qp="detail">打开完整详情</button>
            <button type="button" class="btn" data-qp="fav" aria-pressed="${fav}">${uiIcon("heart", { size: 14 })}<span>${fav ? "已收藏" : "收藏"}</span></button>
            <button type="button" class="btn" data-qp="copy">${uiIcon("copy", { size: 14 })}<span>复制提示词</span></button>
            <button type="button" class="btn btn-ghost" data-qp="similar">查看同类</button>
            ${dlUrl ? `<a class="btn btn-ghost" href="${esc(dlUrl)}" target="_blank" rel="noopener noreferrer" download>${uiIcon("download", { size: 14 })}<span>${dlLabel}</span></a>` : ""}
          </div>
          <div class="lk-qp-meta">${buildQuickPreviewMeta(item, data, data.taxonomy, opts.f01Index, opts.currentAtlasIdx, opts.currentAtlasData)}</div>
        </aside>
      </div>`;

    const range = overlay.querySelector(".lk-qp-pair input[type=range]");
    if (range) {
      range.oninput = () => range.closest(".lk-qp-pair").style.setProperty("--x", `${range.value}%`);
    }
    // 同时间只播一路音频
    overlay.querySelectorAll("audio,video").forEach((el) => {
      el.addEventListener("play", () => {
        document.querySelectorAll("audio,video").forEach((other) => { if (other !== el && !other.muted) other.pause(); });
      });
    });
  };

  const stopMedia = () => {
    overlay.querySelectorAll("video,audio").forEach((el) => { el.pause(); el.removeAttribute("src"); el.load(); });
  };

  const close = () => {
    stopMedia();
    document.removeEventListener("keydown", onKey);
    overlay.remove();
    prevActive?.focus?.({ preventScroll: true });
  };

  const step = (delta) => {
    const pos = idxOf();
    const next = pos + delta;
    if (pos < 0 || next < 0 || next >= order.length) return;
    stopMedia();
    curId = order[next];
    render();
    overlay.querySelector(delta < 0 ? "[data-qp=prev]" : "[data-qp=next]")?.focus({ preventScroll: true });
  };

  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
  };

  // 移动端左右滑动切换、下滑关闭
  let touchX = 0, touchY = 0;
  overlay.addEventListener("touchstart", (e) => {
    if (e.target.closest("input[type=range]")) return;
    const t = e.touches[0];
    touchX = t.clientX;
    touchY = t.clientY;
  }, { passive: true });
  overlay.addEventListener("touchend", (e) => {
    if (!touchX && !touchY) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchX;
    const dy = t.clientY - touchY;
    touchX = 0; touchY = 0;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) step(dx < 0 ? 1 : -1);
    else if (dy > 90 && Math.abs(dy) > Math.abs(dx) * 1.5 && e.target.closest(".lk-qp-media")) close();
  }, { passive: true });

  overlay.onclick = async (e) => {
    const hexBtn = e.target.closest("[data-hex]");
    if (hexBtn) {
      copy(ctx, hexBtn.dataset.hex, `已复制色值 ${hexBtn.dataset.hex}`);
      return;
    }
    const b = e.target.closest("[data-qp]");
    if (!b) return;
    const act = b.dataset.qp;
    const item = names[curId];
    if (act === "close") close();
    else if (act === "prev") step(-1);
    else if (act === "next") step(1);
    else if (act === "detail") { close(); opts.onDetail?.(curId); }
    else if (act === "fav") {
      const on = b.getAttribute("aria-pressed") !== "true";
      b.setAttribute("aria-pressed", String(on));
      b.querySelector("span").textContent = on ? "已收藏" : "收藏";
      try {
        data.user = await looks.act("favorite", { id: curId, on });
        opts.onFavSync?.(curId, on);
      } catch (err) {
        b.setAttribute("aria-pressed", String(!on));
        b.querySelector("span").textContent = !on ? "已收藏" : "收藏";
        ctx.toast(`没收藏成功：${err.message}`, true);
      }
    } else if (act === "copy") {
      try {
        const r = await looks.act("prompt", { id: curId, kind: "main" });
        copy(ctx, r.text, `已复制「${item.name}」的${data.promptNames[r.kind][0]}提示词`);
        looks.act("copied", { id: curId }).catch(() => {});
      } catch (err) {
        ctx.toast(err.message, true);
      }
    } else if (act === "similar") {
      close();
      opts.onSimilar?.(item);
    }
  };

  host.append(overlay);
  render();
  document.addEventListener("keydown", onKey);
  overlay.querySelector(".lk-qp-close")?.focus({ preventScroll: true });
}

/** 主发现页入口。 */
export function discover(v, dialogs) {
  const { data, body, env, ctx } = v;
  const m = memory;
  const tax = data.taxonomy;
  const libs = Object.fromEntries(tax.libs.map((x) => [x.code, x]));
  const libToFields = buildLibToFieldsMap(tax);
  const fields = tax.fields || [];
  const fieldById = Object.fromEntries(fields.map((f) => [f.id, f]));

  // 兼容旧的库直链（例如 #looks?d=craft&l=V02）
  if (m.l && libs[m.l] && m.d !== "mine" && m.d !== "front" && !m.field) {
    const fids = libToFields.get(m.l) || [];
    if (fids.length) {
      m.field = fids[0];
      m.d = "discover";
    }
  }
  if (m.d === "style") m.d = "discover";
  if (m.d === "craft" && !["want", "see"].includes(m.v) && !m.l) {
    m.field = MOVED[m.g] || m.g || m.field;
    if (m.field && fieldById[m.field]) { m.d = "discover"; m.g = ""; }
  }

  const loadedAtlasData = new Map();  // fieldId -> raw atlas payload
  const loadedAtlasIndex = new Map(); // fieldId -> buildAtlasIndex result
  let openPopover = null; // 当前打开的轻量悬浮筛选面板 key ("dim:<k>" | "cat" | "more-nav" | "cardmenu:<id>")
  let currentWallStop = () => {};
  let hits = null, extra = null, seq = 0, stop = () => {};

  const isSpecialRoute = () =>
    ["front", "lab", "mine", "tech"].includes(m.d) ||
    (m.d === "craft" && ["want", "see"].includes(m.v));

  const currentFieldObj = () => (m.field ? fieldById[m.field] : null);
  const contentWidthNow = () => {
    const el = body.querySelector(".lk-results");
    if (el && el.clientWidth > 0) return el.clientWidth;
    if (body.clientWidth > 0) return Math.max(320, body.clientWidth - 48);
    return window.innerWidth;
  };
  const savedColsNow = () => effectiveCols(contentWidthNow(), getSavedCols());
  const densityLabel = () => `${savedColsNow()} 列`;

  // 扁平化四行信息架构骨架（零领域介绍过渡页，进页即看作品！）
  body.innerHTML = `
    <div class="lk-sticky-top lk-chrome">
      <header class="lk-head">
        <h1 class="lk-brand-title">${env.embedded ? esc(env.scopeLabel ? `给${env.scopeLabel}选风格` : "选风格与手法") : "创作灵感库"}</h1>
        <form class="lk-ask" role="search">
          <label class="sr-only" for="lk-q">搜索风格、编号、英文或别名</label>
          ${uiIcon("search", { size: 14, className: "lk-search-ico" })}
          <input id="lk-q" autocomplete="off" maxlength="300" value="${esc(m.q)}" placeholder="搜风格、技法、英文或别名…">
          <button type="button" class="lk-ask-clear" data-a="noq" aria-label="清除搜索"${m.q ? "" : " hidden"}>${uiIcon("x", { size: 14 })}</button>
          <button class="lk-ask-go" type="submit" title="根据描述推荐三个方向">三个方向</button>
        </form>
        <div class="lk-top-acts">
          <div class="lk-density" role="group" aria-label="瀑布流列数密度">
            <button type="button" class="lk-dens-btn" data-dens="-1" aria-label="减少列数">−</button>
            <input type="range" class="lk-dens-range" min="3" max="8" step="1" value="${Math.min(8, Math.max(3, savedColsNow()))}" aria-label="桌面列数">
            <button type="button" class="lk-dens-btn" data-dens="1" aria-label="增加列数">+</button>
            <span class="lk-dens-val tnum">${densityLabel()}</span>
          </div>
          <button type="button" class="lk-icon-btn" data-a="quickfav" aria-pressed="${m.d === "mine" && (m.l || "favorites") === "favorites"}" title="我的收藏" aria-label="收藏">${uiIcon("heart", { size: 15 })}<span>收藏</span></button>
          <button type="button" class="lk-icon-btn" data-d="mine" aria-pressed="${m.d === "mine" && m.l !== "favorites"}" title="我的资产与历史">${uiIcon("folder", { size: 15 })}<span>我的</span></button>
          <button type="button" class="btn btn-sm lk-add-btn" data-a="add">${uiIcon("plus", { size: 14 })}<span>收录</span></button>
          ${data.pending ? `<button type="button" class="btn btn-ghost btn-sm" data-a="pending">待确认 ${data.pending}</button>` : ""}
          ${v.darkroomBtn ? v.darkroomBtn() : ""}
        </div>
      </header>
      <div class="lk-field-row">
        <nav class="lk-field-nav" aria-label="18 个专业领域">
          <button type="button" class="lk-field-tab${!isSpecialRoute() && !m.field ? " is-active" : ""}" data-field="">全部</button>
          ${fields.map((f) => `<button type="button" class="lk-field-tab${!isSpecialRoute() && m.field === f.id ? " is-active" : ""}" data-field="${esc(f.id)}" title="${esc(f.say)}">${esc(cleanName(f.name))}</button>`).join("")}
        </nav>
        <div class="lk-field-side">
          <button type="button" class="lk-sub-link${m.d === "front" ? " is-active" : ""}" data-d="front">专题</button>
          <button type="button" class="lk-sub-link${m.d === "lab" ? " is-active" : ""}" data-d="lab">研究室</button>
          <div class="lk-pop-anchor">
            <button type="button" class="lk-sub-link" data-pop="more-nav" aria-expanded="false">更多 ${uiIcon("chevron-down", { size: 12 })}</button>
          </div>
        </div>
      </div>
      <div class="lk-filter-bar" role="region" aria-label="当前视图筛选"></div>
      <div class="lk-active-bar" hidden></div>
    </div>
    <div class="lk-pop lk-pop-portal" data-pop-portal hidden></div>
    <div class="lk-tasks"></div>
    <div class="lk-subnav"></div>
    <section class="lk-found" aria-live="polite"></section>
    <div class="lk-morebox" id="lk-more"${m.more ? "" : " hidden"}></div>
    <div class="lk-hits"></div>
    <div class="lk-no-direct"></div>
    <div class="lk-results"></div>`;

  const $ = (s) => body.querySelector(s);
  const input = $("#lk-q");
  const clearBtn = $(".lk-ask-clear");
  const filterBar = $(".lk-filter-bar");
  const activeBar = $(".lk-active-bar");
  const popPortal = $("[data-pop-portal]");
  const out = $(".lk-results");
  const found = $(".lk-found");

  v.cleanups.push(() => {
    stop();
    document.removeEventListener("click", onDocClick);
    document.removeEventListener("keydown", onEscPop);
    window.removeEventListener("resize", closeAllPopovers);
  });

  // 移动端向下滚动超过 80px 自动平滑折叠第 1 行搜索顶栏，上滑立即展开（带冷却锁与回滞，防止 scrollHeight 变化引发反馈抖动）
  const chromeEl = $(".lk-chrome");
  const scrollTarget = scroller(body) || window;
  let lastScrollY = scrollTarget === window ? window.scrollY : scrollTarget.scrollTop;
  let scrollRaf = 0;
  let compactLockUntil = 0;
  const onChromeScroll = () => {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0;
      if (!chromeEl?.isConnected) return;
      if (window.innerWidth > 640) {
        chromeEl.classList.remove("is-compact");
        return;
      }
      const curY = scrollTarget === window ? window.scrollY : scrollTarget.scrollTop;
      const now = performance.now();
      // 过渡期忽略因高度折叠引起的浏览器补偿 scroll 事件，避免抖动回弹
      if (now < compactLockUntil) {
        lastScrollY = curY;
        return;
      }
      const delta = curY - lastScrollY;
      const isCompact = chromeEl.classList.contains("is-compact");
      if (curY < 48 && isCompact) {
        chromeEl.classList.remove("is-compact");
        compactLockUntil = now + 280;
      } else if (!isCompact && curY > 80 && delta > 8) {
        chromeEl.classList.add("is-compact");
        compactLockUntil = now + 280;
      } else if (isCompact && delta < -12) {
        chromeEl.classList.remove("is-compact");
        compactLockUntil = now + 280;
      }
      lastScrollY = curY;
    });
  };
  scrollTarget.addEventListener("scroll", onChromeScroll, { passive: true });
  v.cleanups.push(() => {
    cancelAnimationFrame(scrollRaf);
    scrollTarget.removeEventListener("scroll", onChromeScroll);
  });

  const closeAllPopovers = () => {
    openPopover = null;
    if (popPortal) {
      popPortal.hidden = true;
      popPortal.className = "lk-pop lk-pop-portal";
      popPortal.replaceChildren();
    }
    body.querySelectorAll("[data-pop]").forEach((b) => b.setAttribute("aria-expanded", "false"));
    body.querySelectorAll(".lk-card-menu").forEach((mEl) => { mEl.hidden = true; });
  };

  /** 将悬浮面板定位到触发按钮下方（避开 overflow-x:auto 裁切，移动端自动底部抽屉）。 */
  const openPortalFor = (key, triggerEl, html, extraClass = "") => {
    if (!popPortal) return;
    openPopover = key;
    popPortal.className = `lk-pop lk-pop-portal ${extraClass}`.trim();
    popPortal.innerHTML = html;
    popPortal.hidden = false;
    if (window.innerWidth > 640 && triggerEl) {
      const r = triggerEl.getBoundingClientRect();
      const pw = Math.min(extraClass.includes("lk-pop-cat") ? 420 : extraClass.includes("lk-pop-nav") ? 156 : 280, window.innerWidth - 24);
      const left = Math.max(12, Math.min(r.left, window.innerWidth - pw - 12));
      const top = Math.min(r.bottom + 6, Math.max(12, window.innerHeight - (extraClass.includes("lk-pop-cat") ? 420 : 280)));
      popPortal.style.setProperty("--x", `${Math.round(left)}px`);
      popPortal.style.setProperty("--y", `${Math.round(top)}px`);
      popPortal.style.setProperty("--w", `${Math.round(pw)}px`);
    }
    body.querySelectorAll("[data-pop]").forEach((b) => b.setAttribute("aria-expanded", String(b.dataset.pop === key)));
  };

  const onDocClick = (e) => {
    if (!e.target.closest?.("[data-pop], [data-pop-portal], .lk-card-menu-wrap")) closeAllPopovers();
  };
  const onEscPop = (e) => {
    if (e.key === "Escape" && openPopover && !body.closest(".lk")?.querySelector(".lk-qp")) {
      closeAllPopovers();
    }
  };
  document.addEventListener("click", onDocClick);
  document.addEventListener("keydown", onEscPop);
  window.addEventListener("resize", closeAllPopovers);

  /** 异步加载并缓存某个领域的图谱数据。 */
  async function ensureAtlas(fid) {
    if (!fid) return null;
    if (loadedAtlasIndex.has(fid)) return loadedAtlasIndex.get(fid);
    try {
      const d = await atlas(fid);
      loadedAtlasData.set(fid, d);
      const idx = buildAtlasIndex(d);
      loadedAtlasIndex.set(fid, idx);
      return idx;
    } catch {
      return null;
    }
  }

  // 预热 F01 图谱以便九维交叉筛选与快速预览即时可用
  ensureAtlas("01").then(() => {
    if (!body.isConnected) return;
    if (m.field === "01" && !isSpecialRoute()) renderFilterBar();
  });

  const options = {
    kind: Object.entries(KIND).filter(([k]) => k !== "tech"),
    mood: data.moods.map((x) => [x, x]),
    content: data.contents.map((x) => [x, x]),
    ready: Object.entries(READY),
  };
  const matchFilter = {
    kind: (i, x) => i.kind === x,
    ready: (i, x) => i.states[x],
    mood: (i, x) => (i.facets.moods || []).includes(x) || i.tags.includes(x),
    content: (i, x) => (i.facets.contents || []).includes(x) || i.tags.includes(x),
  };
  const toneKeys = () => TONE_SWATCHES.find(([id]) => id === m.tone)?.[3] || [];
  const matchTone = (i) => {
    if (!m.tone) return true;
    const bag = `${i.name} ${i.line || ""} ${(i.tags || []).join(" ")} ${(i.facets?.moods || []).join(" ")}`;
    return toneKeys().some((kw) => bag.includes(kw));
  };

  /** 判断当前隔离数量。 */
  const quarantinedCount = () =>
    typeof data.quarantineSummary?.hidden === "number"
      ? data.quarantineSummary.hidden
      : data.items.filter((i) => i.quarantined).length;

  /** 核心筛选引擎（支持排除某一条件做实时计数与智能放宽）。 */
  function evaluateItems(skip = null) {
    const basePool = hits || data.items;
    const fid = m.field;
    const aIdx = fid ? loadedAtlasIndex.get(fid) : null;

    return basePool.filter((item) => {
      // 默认隐藏隔离项（除非用户在「查看已隔离」开启，或在「我的」收藏/历史视图）
      if (m.d !== "mine" && m.iso !== "1" && skip?.type !== "iso") {
        if (item.quarantined) return false;
      }

      // 特殊去向
      if (m.d === "tech") return item.kind === "tech";
      if (m.d === "mine") {
        if (m.l === "own") { if (!item.own) return false; }
        else if (m.l === "pending") { if (!item.pending) return false; }
        else {
          const ids = data.user[m.l || "favorites"] || [];
          if (!ids.includes(item.id)) return false;
        }
      } else {
        // 默认画廊不混入纯技术索引条目（搜索时除外）
        if (!hits && item.kind === "tech") return false;
      }

      // 18 域筛选
      if (fid && m.d !== "mine" && skip?.type !== "field") {
        const fids = getItemFieldIds(item, libToFields, loadedAtlasIndex);
        if (!fids.includes(fid)) return false;
      }

      // 大类/小类筛选
      if (m.sub && fid && skip?.type !== "sub") {
        const aData = loadedAtlasData.get(fid);
        const itemSubs = aIdx?.assetSubs?.get(item.id);
        const matchSub =
          item.sub === m.sub ||
          (itemSubs && (itemSubs.has(m.sub) || (m.sub.length === 1 && [...itemSubs].some((s) => s.startsWith(m.sub))))) ||
          (aData?.sub?.[m.sub]?.name && item.sub === aData.sub[m.sub].name);
        if (!matchSub) return false;
      }

      // 多维交叉筛选（同维多选 OR，跨维 AND）
      if (fid && Object.keys(m.dimPick).length) {
        const itemDims = getItemDimValues(item, fid, aIdx);
        for (const [axisKey, wantVals] of Object.entries(m.dimPick)) {
          if (!wantVals?.length) continue;
          const activeVals =
            skip?.type === "dim" && skip.key === axisKey
              ? wantVals.filter((x) => x !== skip.val)
              : wantVals;
          if (!activeVals.length) continue;
          if (skip?.type === "axis" && skip.key === axisKey) continue;
          const have = asList(itemDims[axisKey]);
          if (!activeVals.some((v) => have.includes(v))) return false;
        }
      }

      // 媒体类型筛选
      if (m.media && skip?.type !== "media") {
        if (!matchMedia(data, item, m.media)) return false;
      }

      // 色系筛选
      if (m.tone && skip?.type !== "tone") {
        if (!matchTone(item)) return false;
      }

      // 高级通用筛选
      for (const [k] of FILTERS) {
        if (!m[k].length) continue;
        const vals = skip?.type === "filter" && skip.key === k ? m[k].filter((x) => x !== skip.val) : m[k];
        if (vals.length && !vals.some((x) => matchFilter[k](item, x))) return false;
      }

      return true;
    });
  }

  /** 判断是否存在任意筛选条件。 */
  const hasActiveConditions = () =>
    Boolean(
      m.q ||
      m.media ||
      m.sub ||
      m.tone ||
      m.iso === "1" ||
      m.marks ||
      FILTERS.some(([k]) => m[k].length) ||
      Object.values(m.dimPick).some((arr) => arr?.length)
    );

  /** 更新第 1 行密度滑块 UI，与瀑布流实际渲染列数 --cols 严格一致。 */
  function syncDensityUI(explicitCols = null) {
    const liveCols = explicitCols || (typeof currentWallStop.getCols === "function" ? currentWallStop.getCols() : 0) || savedColsNow();
    const range = $(".lk-dens-range");
    const val = $(".lk-dens-val");
    if (range) range.value = String(Math.min(8, Math.max(3, liveCols)));
    if (val) val.textContent = `${liveCols} 列`;
  }

  /** 为横向滚动容器自动更新左右渐隐提示状态（仅在真正溢出可滚动时出现）。 */
  function bindScrollFades(el) {
    if (!el) return;
    const update = () => {
      if (!el.isConnected) return;
      const l = el.scrollLeft > 2;
      const r = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
      el.classList.toggle("is-fade-l", l && !r);
      el.classList.toggle("is-fade-r", r && !l);
      el.classList.toggle("is-fade-lr", l && r);
    };
    if (!el.dataset.fadeBound) {
      el.dataset.fadeBound = "1";
      el.addEventListener("scroll", update, { passive: true });
      if (typeof ResizeObserver !== "undefined") {
        const ro = new ResizeObserver(update);
        ro.observe(el);
        v.cleanups.push(() => ro.disconnect());
      }
    }
    requestAnimationFrame(update);
  }

  /** 更新第 2 行 18 域标签激活态。 */
  function syncFieldNav() {
    const special = isSpecialRoute();
    body.querySelectorAll(".lk-field-tab").forEach((b) => {
      const active = !special && (b.dataset.field || "") === (m.field || "");
      b.classList.toggle("is-active", active);
      if (active) b.setAttribute("aria-current", "true");
      else b.removeAttribute("aria-current");
    });
    body.querySelectorAll(".lk-sub-link[data-d]").forEach((b) => {
      b.classList.toggle("is-active", m.d === b.dataset.d);
    });
    const favBtn = $('[data-a="quickfav"]');
    if (favBtn) favBtn.setAttribute("aria-pressed", String(m.d === "mine" && (m.l || "favorites") === "favorites"));
    const mineBtn = $('.lk-top-acts [data-d="mine"]');
    if (mineBtn) mineBtn.setAttribute("aria-pressed", String(m.d === "mine" && m.l !== "favorites"));
    if (!special && m.field) {
      requestAnimationFrame(() => {
        const nav = body.querySelector(".lk-field-nav");
        const act = nav?.querySelector(".lk-field-tab.is-active");
        if (!nav || !act) return;
        const nr = nav.getBoundingClientRect();
        const ar = act.getBoundingClientRect();
        if (ar.left < nr.left + 8 || ar.right > nr.right - 8) {
          const targetLeft = nav.scrollLeft + (ar.left - nr.left) - (nr.width - ar.width) / 2;
          nav.scrollLeft = Math.max(0, targetLeft);
        }
      });
    }
  }

  /** 渲染悬浮维度面板内容（实时统计每个取值若勾选可匹配多少项，支持面板内搜索）。 */
  function buildDimPopoverHtml(fid, axisKey, searchTerm = "") {
    const aData = loadedAtlasData.get(fid);
    const aIdx = loadedAtlasIndex.get(fid);
    if (!aData || !aIdx) return `<div class="lk-pop-empty">正在加载维度数据…</div>`;
    const axisName = aData.axes?.[axisKey]?.name || (fid === "01" ? F01_AXIS_NAMES[axisKey] : axisKey);
    const allVals = aIdx.axisOptions[axisKey] || [];
    const selected = m.dimPick[axisKey] || [];
    // 若当前在「作品」视图，统计每个值匹配的作品数；在「词条」视图统计词条数
    const isTerms = m.fview === "terms";
    const pool = isTerms
      ? (aData.terms || []).filter((t) => !["alias", "moved", "archive"].includes(t.state))
      : evaluateItems({ type: "axis", key: axisKey });

    const counts = new Map();
    for (const val of allVals) counts.set(val, 0);
    for (const entry of pool) {
      const dm = isTerms ? (entry.dimValues || {}) : getItemDimValues(entry, fid, aIdx);
      const have = asList(dm[axisKey]);
      for (const v of have) counts.set(v, (counts.get(v) || 0) + 1);
    }

    const q = searchTerm.trim().toLowerCase();
    const list = [...counts.entries()]
      .filter(([val, n]) => (n > 0 || selected.includes(val)) && (!q || val.toLowerCase().includes(q)))
      .sort((a, b) => {
        const as = selected.includes(a[0]) ? 1 : 0;
        const bs = selected.includes(b[0]) ? 1 : 0;
        return bs - as || b[1] - a[1];
      });

    return `
      <div class="lk-pop-head">
        <strong>${esc(axisName)}</strong>
        <span class="lk-pop-tip">同维多选或</span>
        ${selected.length ? `<button type="button" class="lk-link" data-clearaxis="${esc(axisKey)}">清空</button>` : ""}
      </div>
      ${allVals.length > 10 ? `<input type="search" class="lk-pop-search" data-popsearch="${esc(axisKey)}" value="${esc(searchTerm)}" placeholder="筛选${esc(axisName)}…">` : ""}
      <div class="lk-pop-list">
        ${list.length
          ? list.map(([val, n]) => {
              const on = selected.includes(val);
              return `<button type="button" class="lk-pop-opt${on ? " is-on" : ""}" data-dimval="${esc(axisKey)}::${esc(val)}" aria-pressed="${on}"><span>${esc(val)}</span><small class="tnum">${n}</small></button>`;
            }).join("")
          : `<p class="lk-pop-empty">${q ? "没有匹配的选项" : "当前筛选下无可用取值"}</p>`}
      </div>`;
  }

  /** 渲染领域大类 / 小类悬浮面板（真实计数，不再硬编码 F01）。 */
  function buildCatPopoverHtml(fid) {
    const aData = loadedAtlasData.get(fid);
    if (!aData) return `<div class="lk-pop-empty">正在加载分类…</div>`;
    const groups = aData.groups || [];
    const subs = aData.subs || [];
    const liveTerms = (aData.terms || []).filter((t) => !["alias", "moved", "archive"].includes(t.state));
    const subCnt = (sid) => liveTerms.filter((t) => t.sub === sid || (t.also || []).includes(sid)).length;
    return `
      <div class="lk-pop-head">
        <strong>${groups.length} 大类 / ${subs.length} 小类</strong>
        ${m.sub ? `<button type="button" class="lk-link" data-picksub="">查看全部</button>` : ""}
      </div>
      <div class="lk-pop-cats">
        ${groups.map((g) => {
          const gSubs = subs.filter((s) => String(s.id).startsWith(g.id));
          return `<div class="lk-pop-catgroup">
            <button type="button" class="lk-pop-cathead${m.sub === g.id ? " is-on" : ""}" data-picksub="${esc(g.id)}">${esc(cleanName(g.name))}</button>
            <div class="lk-pop-catsubs">${gSubs.map((s) => `<button type="button" class="lk-pop-catsub${m.sub === s.id ? " is-on" : ""}" data-picksub="${esc(s.id)}">${esc(cleanName(s.name))} <small class="tnum">${subCnt(s.id)}</small></button>`).join("")}</div>
          </div>`;
        }).join("")}
      </div>`;
  }

  /** 渲染第 3 行：当前领域专属筛选条（统一整合，不拆割裂三套系统）。 */
  function renderFilterBar() {
    if (isSpecialRoute()) {
      filterBar.hidden = true;
      activeBar.hidden = true;
      return;
    }
    filterBar.hidden = false;
    const fid = m.field;
    const qCount = quarantinedCount();
    const isoBtn = qCount > 0 || m.iso === "1"
      ? `<button type="button" class="lk-fchip${m.iso === "1" ? " is-on" : ""}" data-a="toggleiso" aria-pressed="${m.iso === "1"}">${m.iso === "1" ? "已含隔离" : `已隔离 ${qCount}`}</button>`
      : "";

    if (!fid) {
      // 选中「全部」：媒体类型 + 已收藏筛选 + 色系微点 + 隔离 + 更多筛选
      const saved = savedFiltersOf(data);
      const savedHtml = saved.length
        ? `<div class="lk-saved-group" role="group" aria-label="已收藏筛选">${saved.slice(0, 6).map((sf) => `<span class="lk-saved-chip"><button type="button" data-applysf="${esc(sf.id)}">${esc(sf.name)}</button><button type="button" class="lk-saved-x" data-dropsf="${esc(sf.id)}" aria-label="删除保存的筛选 ${esc(sf.name)}">×</button></span>`).join("")}</div>`
        : "";
      filterBar.innerHTML = `
        <div class="lk-filter-scroll">
          <div class="lk-media-seg" role="group" aria-label="内容类型">
            ${MEDIA_TYPES.map(([val, lbl]) => `<button type="button" class="lk-fchip${m.media === val ? " is-on" : ""}" data-media="${val}" aria-pressed="${m.media === val}">${lbl}</button>`).join("")}
          </div>
          ${savedHtml}
        </div>
        <div class="lk-filter-tail">
          <div class="lk-swatches" role="group" aria-label="色系筛选">${TONE_SWATCHES.map(([id, cls, lbl]) => `<button type="button" class="lk-swatch-btn${m.tone === id ? " is-active" : ""}" data-tone="${id}" aria-pressed="${m.tone === id}" aria-label="按${lbl}筛选" title="${lbl}"><span class="lk-swatch-dot ${cls}" aria-hidden="true"></span></button>`).join("")}</div>
          ${isoBtn}
          <button type="button" class="lk-fchip${m.more ? " is-on" : ""}" data-a="more" aria-expanded="${m.more}" aria-controls="lk-more">${uiIcon("sliders-horizontal", { size: 13 })}<span>筛选</span></button>
        </div>`;
      bindScrollFades(filterBar.querySelector(".lk-filter-scroll"));
      return;
    }

    // 选中 01..18：加载并渲染该领域专属维度
    const aData = loadedAtlasData.get(fid);
    const aIdx = loadedAtlasIndex.get(fid);
    const axisKeys = fid === "01"
      ? (aIdx?.axisOrder?.length ? aIdx.axisOrder : F01_AXIS_ORDER)
      : (aIdx?.axisOrder || []);

    const dimButtons = axisKeys.map((k) => {
      const axisMeta = aData?.axes?.[k];
      const name = axisMeta?.name || (fid === "01" ? F01_AXIS_NAMES[k] : k);
      const shortLabel = axisMeta?.short || name;
      const tip = axisMeta?.ask ? `${name} · ${axisMeta.ask}` : name;
      const selCount = (m.dimPick[k] || []).length;
      const key = `dim:${k}`;
      const isOpen = openPopover === key;
      return `<button type="button" class="lk-fchip${selCount ? " is-on" : ""}" data-pop="${esc(key)}" data-axis-name="${esc(name)}" title="${esc(tip)}" aria-expanded="${isOpen}">
        <span>${esc(shortLabel)}</span>${selCount ? `<em class="lk-fcount tnum">${selCount}</em>` : ""}${uiIcon("chevron-down", { size: 12 })}
      </button>`;
    }).join("");

    const catLabel = m.sub
      ? (aData?.sub?.[m.sub]?.name || aData?.group?.[m.sub]?.name || m.sub)
      : (aData?.groups?.length ? `分类 ${aData.groups.length}/${aData.subs.length}` : "分类");

    const loadingNote = !aData ? `<span class="lk-fchip is-muted">加载维度中…</span>` : "";

    filterBar.innerHTML = `
      <div class="lk-filter-scroll">
        <button type="button" class="lk-fchip${!Object.keys(m.dimPick).length && !m.sub && !m.media ? " is-on" : ""}" data-a="resetfield">全部作品</button>
        ${dimButtons || loadingNote}
        ${aData?.groups?.length ? `<button type="button" class="lk-fchip${m.sub ? " is-on" : ""}" data-pop="cat" aria-expanded="${openPopover === "cat"}">
          <span>${esc(cleanName(catLabel))}</span>${uiIcon("chevron-down", { size: 12 })}
        </button>` : ""}
      </div>
      <div class="lk-filter-tail">
        <div class="lk-view-seg" role="group" aria-label="浏览对象">
          <button type="button" class="lk-fchip${m.fview === "works" ? " is-on" : ""}" data-fview="works" aria-pressed="${m.fview === "works"}">作品</button>
          <button type="button" class="lk-fchip${m.fview === "terms" ? " is-on" : ""}" data-fview="terms" aria-pressed="${m.fview === "terms"}">词条</button>
        </div>
        ${isoBtn}
        <button type="button" class="lk-fchip${m.more ? " is-on" : ""}" data-a="more" aria-expanded="${m.more}" aria-controls="lk-more">${uiIcon("sliders-horizontal", { size: 13 })}<span>筛选</span></button>
      </div>`;
    bindScrollFades(filterBar.querySelector(".lk-filter-scroll"));
  }

  /** 渲染第 4 行：已选条件条（仅在有条件时出现）。 */
  function renderActiveBar(countNum, label = "项") {
    if (isSpecialRoute() || !hasActiveConditions()) {
      activeBar.hidden = true;
      activeBar.replaceChildren();
      return;
    }
    const chips = [];
    const fid = m.field;
    const aData = fid ? loadedAtlasData.get(fid) : null;

    if (m.q) chips.push(`<span class="lk-achip">搜索：${esc(m.q)}<button type="button" data-a="noq" aria-label="清除搜索">×</button></span>`);
    if (m.media) {
      const ml = MEDIA_TYPES.find(([k]) => k === m.media)?.[1] || m.media;
      chips.push(`<span class="lk-achip">类型：${esc(ml)}<button type="button" data-media="" aria-label="移除类型 ${esc(ml)}">×</button></span>`);
    }
    if (m.sub) {
      const sl = aData?.sub?.[m.sub]?.name || aData?.group?.[m.sub]?.name || m.sub;
      chips.push(`<span class="lk-achip">分类：${esc(cleanName(sl))}<button type="button" data-picksub="" aria-label="移除分类">×</button></span>`);
    }
    for (const [k, vals] of Object.entries(m.dimPick)) {
      const axName = aData?.axes?.[k]?.name || (fid === "01" ? F01_AXIS_NAMES[k] : k);
      for (const val of vals || []) {
        chips.push(`<span class="lk-achip">${esc(axName)}：${esc(val)}<button type="button" data-rmdim="${esc(k)}::${esc(val)}" aria-label="移除 ${esc(axName)}：${esc(val)}">×</button></span>`);
      }
    }
    if (m.tone) {
      const tn = TONE_SWATCHES.find(([id]) => id === m.tone)?.[2] || m.tone;
      chips.push(`<span class="lk-achip">色系：${esc(tn)}<button type="button" data-tone="${esc(m.tone)}" aria-label="移除色系">×</button></span>`);
    }
    for (const [k] of FILTERS) {
      for (const val of m[k]) {
        const lbl = options[k].find(([y]) => y === val)?.[1] || val;
        chips.push(`<span class="lk-achip">${esc(lbl)}<button type="button" data-off="${k}:${esc(val)}" aria-label="移除 ${esc(lbl)}">×</button></span>`);
      }
    }
    if (m.marks) {
      for (const mk of m.marks.split(";").filter(Boolean)) {
        chips.push(`<span class="lk-achip">${esc(sayMark(mk))}<button type="button" data-unmark="${esc(mk)}" aria-label="移除 ${esc(sayMark(mk))}">×</button></span>`);
      }
    }
    if (m.iso === "1") {
      chips.push(`<span class="lk-achip">包含已隔离<button type="button" data-a="toggleiso" aria-label="隐藏已隔离">×</button></span>`);
    }

    activeBar.hidden = false;
    activeBar.innerHTML = `
      <div class="lk-active-chips">${chips.join("")}</div>
      <div class="lk-active-acts">
        <button type="button" class="lk-link" data-a="savefilter">保存组合</button>
        <button type="button" class="lk-link" data-a="clear">清除全部</button>
        <output class="lk-active-count tnum" aria-live="polite">${countNum} ${label}</output>
      </div>`;
  }

  /** 无结果智能放宽建议：逐个试算移除单条件后可恢复多少作品。 */
  function buildRelaxSuggestions() {
    const cands = [];
    const fid = m.field;
    const aData = fid ? loadedAtlasData.get(fid) : null;

    if (m.media) {
      const n = evaluateItems({ type: "media" }).length;
      if (n > 0) cands.push({ label: `类型：${MEDIA_TYPES.find(([k]) => k === m.media)?.[1] || m.media}`, count: n, attr: `data-media=""` });
    }
    if (m.sub) {
      const n = evaluateItems({ type: "sub" }).length;
      const sl = aData?.sub?.[m.sub]?.name || aData?.group?.[m.sub]?.name || m.sub;
      if (n > 0) cands.push({ label: `分类：${cleanName(sl)}`, count: n, attr: `data-picksub=""` });
    }
    for (const [k, vals] of Object.entries(m.dimPick)) {
      const axName = aData?.axes?.[k]?.name || (fid === "01" ? F01_AXIS_NAMES[k] : k);
      for (const val of vals || []) {
        const n = evaluateItems({ type: "dim", key: k, val }).length;
        if (n > 0) cands.push({ label: `${axName}：${val}`, count: n, attr: `data-rmdim="${esc(k)}::${esc(val)}"` });
      }
    }
    if (m.tone) {
      const n = evaluateItems({ type: "tone" }).length;
      if (n > 0) cands.push({ label: `色系：${TONE_SWATCHES.find(([id]) => id === m.tone)?.[2] || m.tone}`, count: n, attr: `data-tone="${esc(m.tone)}"` });
    }
    for (const [k] of FILTERS) {
      for (const val of m[k]) {
        const n = evaluateItems({ type: "filter", key: k, val }).length;
        if (n > 0) cands.push({ label: options[k].find(([y]) => y === val)?.[1] || val, count: n, attr: `data-off="${k}:${esc(val)}"` });
      }
    }
    if (m.iso !== "1" && quarantinedCount() > 0) {
      const n = evaluateItems({ type: "iso" }).length;
      if (n > 0) cands.push({ label: "隐藏已隔离", count: n, attr: `data-a="toggleiso"`, verb: "查看已隔离" });
    }

    cands.sort((a, b) => b.count - a.count);
    if (!cands.length) {
      return `<div class="lk-none"><p>当前组合没有匹配作品。</p><div class="lk-relax-acts"><button type="button" class="btn btn-sm" data-a="clear">清除全部条件</button>${m.q ? `<button type="button" class="btn btn-sm btn-ghost" data-a="noq">清除搜索词</button>` : ""}</div></div>`;
    }
    return `<div class="lk-none lk-relax">
      <p>当前筛选无匹配作品，试试放宽以下条件：</p>
      <div class="lk-relax-acts">
        ${cands.slice(0, 5).map((c) => `<button type="button" class="btn btn-sm" ${c.attr}>${c.verb ? esc(c.verb) : `移除「${esc(c.label)}」`}（恢复 ${c.count} 项）</button>`).join("")}
        <button type="button" class="btn btn-sm btn-ghost" data-a="clear">清除全部</button>
      </div>
    </div>`;
  }

  /** 极简画廊卡片（真实原始比例 --ar，零阴影、外置单行题注、悬停快捷操作）。 */
  function card(i) {
    const c = coverOf(data, i);
    const ar = resolveAspectRatio(i, data);
    const fav = data.user.favorites.includes(i.id);
    const cmp = m.compare.includes(i.id);
    const n = esc(i.name);
    const afterImg = c.pair ? (c.pair[1] || c.pair[0]) : c.poster;
    const pic =
      c.type === "none"
        ? `<span class="lk-words-only">${esc(i.line)}</span>`
        : c.type === "audio"
          ? `<span class="lk-wave" aria-hidden="true"></span><span class="lk-badge-media">${uiIcon("music", { size: 12 })} 试听</span>`
          : afterImg
            ? `<img src="${afterImg}" alt="${n}" loading="lazy" decoding="async">`
            : `<span class="lk-words-only">${esc(i.line)}</span>`;
    const badge = c.pair ? "对照" : c.type === "video" ? "动态" : c.type === "audio" ? "声音" : i.quarantined ? "已隔离" : "";
    const meta = [i.id, badge].filter(Boolean).join(" · ");

    return `<div class="lk-card${i.quarantined ? " is-quarantined" : ""}" data-id="${esc(i.id)}">
      <div class="lk-card-frame">
        <button type="button" class="lk-card-main" data-open="${esc(i.id)}" aria-label="打开 ${n}">
          <span class="lk-pic" style="--ar:${ar}"${c.type === "video" ? ` data-src="${c.src}"` : ""}>${pic}</span>
        </button>
      </div>
      <div class="lk-card-hover-tl">
        <button type="button" class="lk-hbtn lk-hbtn-preview" data-preview="${esc(i.id)}" aria-label="快速预览 ${n}" title="快速预览">${uiIcon("maximize", { size: 13 })}<span>预览</span></button>
      </div>
      <div class="lk-card-acts">
        <button type="button" data-fav="${esc(i.id)}" aria-pressed="${fav}" aria-label="${fav ? "取消收藏" : "收藏"} ${n}" title="${fav ? "取消收藏" : "收藏"}">${uiIcon("heart", { size: 14 })}</button>
        <button type="button" data-copy="${esc(i.id)}" aria-label="复制 ${n} 的提示词" title="复制提示词">${uiIcon("copy", { size: 14 })}</button>
        <div class="lk-card-menu-wrap">
          <button type="button" data-cardmenu="${esc(i.id)}" aria-label="更多操作" title="更多操作">⋯</button>
          <div class="lk-card-menu" hidden>
            <button type="button" data-similar="${esc(i.id)}">查看同类</button>
            <button type="button" data-traits="${esc(i.id)}">查看关联特征</button>
            <button type="button" data-reuse="${esc(i.id)}">获取原图 / 复用</button>
            <button type="button" data-cmp="${esc(i.id)}" aria-pressed="${cmp}">${cmp ? "移出对比" : "加入对比"}</button>
          </div>
        </div>
      </div>
      <div class="lk-cap">
        <button type="button" class="lk-cap-link" data-open="${esc(i.id)}"><b>${n}</b></button>
        <span class="lk-cap-meta tnum">${esc(meta)}</span>
      </div>
    </div>`;
  }

  /** 渲染领域专业词条网格（在 01..18 切换「词条」或无直接关联作品时的优雅呈现）。 */
  function renderTermsView(host, fid, aData) {
    const terms = (aData?.terms || []).filter((t) => !["alias", "moved", "archive"].includes(t.state));
    const filtered = terms.filter((t) => {
      if (m.sub && !(t.sub === m.sub || t.also?.includes(m.sub) || String(t.sub || "").startsWith(m.sub))) return false;
      for (const [axisKey, vals] of Object.entries(m.dimPick)) {
        if (!vals?.length) continue;
        const have = asList(t.dimValues?.[axisKey]);
        if (!vals.some((v) => have.includes(v))) return false;
      }
      if (m.q) {
        const tokens = m.q.toLowerCase().split(/[\s,，、]+/).filter(Boolean);
        const dimText = Object.values(t.dimValues || {}).flat().join(" ");
        const hay = `${t.id || ""} ${t.name} ${t.en || ""} ${(t.aliases || []).join(" ")} ${t.say || ""} ${(t.plain || []).join(" ")} ${(t.signs || []).join(" ")} ${t.when || ""} ${dimText}`.toLowerCase();
        if (!tokens.every((tk) => hay.includes(tk))) return false;
      }
      return true;
    });
    renderActiveBar(filtered.length, "个词条");
    if (!filtered.length) {
      host.innerHTML = buildRelaxSuggestions();
      return () => {};
    }
    const withPic = filtered.filter((t) => (t.links || []).some((l) => v.names[l.id] && coverOf(data, v.names[l.id]).poster));
    const textOnly = filtered.filter((t) => !withPic.includes(t));
    const halts = [];
    if (withPic.length) {
      const box = document.createElement("div");
      host.append(box);
      const tCard = (t) => {
        const l = (t.links || []).find((x) => v.names[x.id] && coverOf(data, v.names[x.id]).poster);
        const item = v.names[l.id];
        const c = coverOf(data, item);
        const ar = resolveAspectRatio(item, data);
        return `<div class="lk-card" data-id="${esc(l.id)}"><div class="lk-card-frame"><button type="button" class="lk-card-main" data-term="${esc(t.id)}"><span class="lk-pic" style="--ar:${ar}"><img src="${c.pair ? (c.pair[1] || c.pair[0]) : c.poster}" alt="${esc(t.name)}" loading="lazy" decoding="async"></span></button></div><div class="lk-cap"><button type="button" class="lk-cap-link" data-term="${esc(t.id)}"><b>${esc(t.name)}</b></button><span class="lk-cap-meta">${l.role === "near" ? "相近参考" : "词条示范"}</span></div></div>`;
      };
      halts.push(drawWall(box, withPic, tCard, {}, { data, getAspect: (t) => { const l = (t.links || []).find((x) => v.names[x.id]); return resolveAspectRatio(v.names[l?.id], data); } }));
    }
    if (textOnly.length) {
      host.insertAdjacentHTML("beforeend", `<ul class="at-words">${textOnly.map((t) => `<li><button type="button" data-term="${esc(t.id)}"><b>${esc(t.name)}</b>${t.say ? `<span>${esc(t.say)}</span>` : ""}<small>${esc(t.en || aData.sub?.[t.sub]?.name || "专业词条")}</small></button></li>`).join("")}</ul>`);
    }
    return () => halts.forEach((f) => f());
  }

  /** 渲染「我的资产」二级导航与特殊内容。 */
  function renderSpecialSubnav() {
    const subnav = $(".lk-subnav");
    if (m.d === "mine") {
      subnav.innerHTML = `<div class="lk-tabs">${MINE.filter(([k]) => !env.embedded || k !== "plates").map(([k, n]) => `<button type="button" data-l="${k}" aria-pressed="${(m.l || "favorites") === k}">${n}</button>`).join("")}</div>`;
    } else if (m.d === "front") {
      subnav.innerHTML = `<div class="lk-tabs" role="group" aria-label="专题">${FRONT.map(([k, n]) => `<button type="button" data-l="${k}" aria-pressed="${m.l === k}">${n}</button>`).join("")}</div>`;
    } else {
      subnav.replaceChildren();
    }
  }

  /** 渲染更多筛选面板（通用 kind/mood/content/ready/marks）。 */
  function renderMoreBox() {
    const mb = $(".lk-morebox");
    const show = !isSpecialRoute() && m.more;
    mb.hidden = !show;
    if (!show) return;
    mb.innerHTML = FILTERS.map(
      ([k, n]) =>
        `<fieldset><legend>${n}</legend>${options[k].map(([x, y]) => `<button type="button" data-on="${k}:${esc(x)}" aria-pressed="${m[k].includes(x)}">${esc(y)}</button>`).join("")}</fieldset>`
    ).join("");
    drawMarks(mb);
  }

  /** 主绘制函数。 */
  function draw() {
    stop();
    stop = () => {};
    currentWallStop = () => {};
    clearBtn.hidden = !m.q;
    syncFieldNav();
    bindScrollFades($(".lk-field-nav"));
    syncDensityUI();
    renderFilterBar();
    renderSpecialSubnav();
    renderMoreBox();

    const noDirectBox = $(".lk-no-direct");
    noDirectBox.replaceChildren();
    $(".lk-tasks").replaceChildren();
    if (m.k && m.d !== "craft") drawTasks($(".lk-tasks"), v);

    // 兼容特殊子路由：专题 / 研究室 / 我的审美 / 配方 / 旧集锦 / 我想要的效果 / 直接看
    if (m.d === "front" && !libs[m.l] && !m.q) {
      $(".lk-hits").replaceChildren();
      m.order = [];
      const at = document.createElement("div");
      out.replaceChildren(at);
      drawFront(at, v, m.l).then((f) => { if (at.isConnected) stop = f; else f(); });
      return;
    }
    if (m.d === "lab" || (m.d === "mine" && m.l === "research")) {
      $(".lk-hits").replaceChildren();
      m.order = [];
      const at = document.createElement("div");
      out.replaceChildren(at);
      drawLab(at, v, m.d === "lab" ? { view: m.s || "all", q: m.q } : { view: "usable", q: m.q, bare: true });
      return;
    }
    if (m.d === "mine" && m.l === "taste") {
      $(".lk-hits").replaceChildren();
      m.order = [];
      const at = document.createElement("div");
      out.replaceChildren(at);
      drawTaste(at, v).then((f) => { if (at.isConnected) stop = f; else f(); });
      return;
    }
    if (m.d === "mine" && m.l === "plates") {
      $(".lk-hits").replaceChildren();
      plates();
      return;
    }
    if (m.d === "mine" && m.l === "recipes") {
      $(".lk-hits").replaceChildren();
      out.innerHTML = data.recipes.length
        ? `<ul class="lk-recipes">${data.recipes.map((r) => `<li><b>${esc(r.name)}</b><small>${esc(r.note || "")}</small><button type="button" class="btn btn-sm" data-recipe="${esc(r.id)}">载入到组合</button></li>`).join("")}</ul>`
        : `<div class="lk-none"><p>还没有配方。把几条组合起来存成配方，下次可以直接用。</p></div>`;
      return;
    }
    if (m.d === "craft" && m.v === "want") {
      $(".lk-hits").replaceChildren();
      const at = document.createElement("div");
      out.replaceChildren(at);
      if (!m.w) {
        m.order = [];
        drawWants(at, v, "").then(() => { const d = document.createElement("div"); at.append(d); drawTasks(d, v); });
      } else {
        drawWant(at, v, m.w, card).then((f) => { if (at.isConnected) stop = f; else f(); });
      }
      return;
    }
    if (m.d === "craft" && m.v === "see") {
      $(".lk-hits").replaceChildren();
      const at = document.createElement("div");
      out.replaceChildren(at);
      drawSee(at, v, card).then((f) => { if (at.isConnected) stop = f; else f(); });
      return;
    }

    // 主瀑布流视图（进页即看作品，或当前 01..18 领域直达筛选）
    const fid = !isSpecialRoute() ? m.field : "";
    if (fid && !loadedAtlasData.has(fid)) {
      ensureAtlas(fid).then((idx) => {
        if (!body.isConnected || m.field !== fid) return;
        if (idx) draw();
      });
    }

    // 显式切换到「词条」视图
    if (fid && m.fview === "terms" && loadedAtlasData.has(fid)) {
      $(".lk-hits").replaceChildren();
      out.replaceChildren();
      const at = document.createElement("div");
      out.append(at);
      stop = renderTermsView(at, fid, loadedAtlasData.get(fid));
      return;
    }

    // 搜索或标注筛选异步请求尚未返回时，不闪显全量 1641 项作品
    if ((m.q || m.marks) && hits === null) {
      $(".lk-hits").replaceChildren();
      renderActiveBar(null, "项");
      out.innerHTML = `<div class="loading-state">正在检索匹配内容…</div>`;
      return;
    }

    let rows = evaluateItems();

    // 若选中某 02..18 领域且暂无直接关联作品（且非搜索），平滑回退展示该领域专业词条 + 简洁说明
    if (fid && !rows.length && !hasActiveConditions() && loadedAtlasData.has(fid)) {
      $(".lk-hits").replaceChildren();
      out.innerHTML = `<p class="lk-inline-note">该领域暂无直接入库作品，以下为已整理的专业词条：</p>`;
      const at = document.createElement("div");
      out.append(at);
      stop = renderTermsView(at, fid, loadedAtlasData.get(fid));
      return;
    }

    // 仅在默认浏览态（无搜索词、非「我的」历史）启用首屏策展排序 + 防同质化打散
    if (!hits && m.d !== "mine" && m.d !== "tech") {
      if (!m.field && m.d === "discover" && !hasActiveConditions()) {
        const utilityRe = /(PPT|演示文稿|幻灯片|新闻播报|播报条|下三分之一|lower.?third|数学演示|公式推导|教学板书|表格|仪表盘|后台界面|UI\s*控件|硬切|字幕条|角标|时间轴组件)/i;
        const scoreItem = (item) => {
          const text = `${item.name || ""} ${item.line || ""} ${item.sub || ""} ${(item.tags || []).join(" ")}`;
          const c = coverOf(data, item);
          if (c.type === "none") return 3;
          if (utilityRe.test(text)) return 2;
          if (item.quarantined || item.qualityTier === "C") return 3;
          const richVisual = item.kind === "style" || (Array.isArray(item.dominantColors) && item.dominantColors.length >= 2) || item.qualityTier === "S";
          return richVisual ? 0 : 1;
        };
        rows = [...rows].sort((a, b) => scoreItem(a) - scoreItem(b));
      }
      rows = diversifyItems(rows, data);
    }

    m.order = rows.map((i) => i.id);

    const hasRefHits = Boolean(m.q && hits && extra && (extra.entries?.length || extra.terms?.length || extra.research?.length || (extra.oldNames || []).some((x) => !x.entry)));
    const emptyDirectWithRefs = Boolean(m.q && !rows.length && hasRefHits);
    drawHits($(".lk-hits"), v, m.q && hits ? extra : null, { nearOnly: emptyDirectWithRefs });
    renderActiveBar(rows.length, "项");

    if (emptyDirectWithRefs) {
      noDirectBox.innerHTML = `<div class="lk-none lk-none-compact"><p>未找到直接匹配的作品或风格条目。</p><button type="button" class="btn btn-sm" data-a="noq">清除搜索</button></div>`;
    }

    out.replaceChildren();
    if (!rows.length) {
      if (m.d === "mine") {
        const msg = {
          favorites: "还没有收藏。在任意作品卡片上点心形即可收藏。",
          recent: "还没有用过。应用到作品后会记录在这里。",
          seen: "还没有浏览记录。",
          own: "还没有自己收录的内容。",
          pending: "没有待整理的条目。",
        }[m.l || "favorites"];
        out.innerHTML = `<div class="lk-none"><p>${msg}</p>${m.l === "own" ? `<button type="button" class="btn btn-sm" data-a="asset">收录一条</button>` : ""}</div>`;
      } else if (!emptyDirectWithRefs) {
        out.innerHTML = buildRelaxSuggestions();
      }
      return;
    }

    const wallHost = document.createElement("div");
    out.append(wallHost);
    currentWallStop = drawWall(wallHost, rows, card, m, {
      data,
      onColsChange: (liveCols) => syncDensityUI(liveCols),
    });
    stop = currentWallStop;
    syncDensityUI();
  }

  /** 旧集锦。 */
  async function plates() {
    out.innerHTML = `<div class="loading-state">正在打开旧集锦…</div>`;
    let styles;
    try { styles = (await api.listStyles()).styles || []; } catch (e) {
      out.innerHTML = `<div class="lk-none"><p>旧集锦没能打开：${esc(e.message)}</p><button type="button" class="btn" data-a="retry">重试</button></div>`;
      return;
    }
    if (!body.isConnected || m.l !== "plates") return;
    out.innerHTML = `<p class="lk-list-note">这些是早期做的试样，可以直接拿来开新片。</p>${plateGallery(styles)}`;
    bindPlateGallery(out, ctx, styles, renderStyleDetail, (st) => openPromoteStyleModal(ctx, st, plates));
    const old = env.plate && out.querySelector(`#style-card-${CSS.escape(env.plate)}`);
    if (old) { old.scrollIntoView({ block: "center" }); old.focus({ preventScroll: true }); }
  }

  const sync = () => env.sync?.(params());
  const redraw = () => { sync(); draw(); };

  async function lookup() {
    const q = input.value.trim();
    const n = ++seq;
    m.q = q;
    clearBtn.hidden = !q;
    sync();
    if (m.d === "lab") return draw();
    if (!q) { m.found = null; found.replaceChildren(); }
    if (!q && !m.marks) { hits = extra = null; return draw(); }
    try {
      const r = await looks.list({ q, marks: m.marks, lite: 1 });
      if (n !== seq || !body.isConnected) return;
      if (r.hits.some((i) => !v.names[i])) {
        Object.assign(data, await looks.list({ pid: env.pid }));
        data.items.forEach((i) => { v.names[i.id] = i; });
        if (n !== seq || !body.isConnected) return;
      }
      hits = r.hits.map((i) => v.names[i]).filter(Boolean);
      extra = r;
      redraw();
    } catch (e) {
      ctx.toast(e.message, true);
    }
  }

  const applyDensity = (next) => {
    const clamped = Math.min(8, Math.max(3, Math.round(next)));
    setSavedCols(clamped);
    syncDensityUI();
    if (typeof currentWallStop.setCols === "function") {
      currentWallStop.setCols(clamped);
    }
  };

  /** 打开快速预览助手。 */
  const showPreview = (id) => {
    openQuickPreview(v, id, {
      f01Index: loadedAtlasIndex.get("01"),
      currentAtlasIdx: m.field ? loadedAtlasIndex.get(m.field) : null,
      currentAtlasData: m.field ? loadedAtlasData.get(m.field) : null,
      onDetail: (targetId) => {
        m.scroll = scroller(body)?.scrollTop || 0;
        m.focus = targetId;
        env.go({ id: targetId });
      },
      onFavSync: (targetId, on) => {
        body.querySelectorAll(`[data-fav="${CSS.escape(targetId)}"]`).forEach((btn) => btn.setAttribute("aria-pressed", String(on)));
      },
      onSimilar: (item) => {
        if (!item) return;
        const fids = getItemFieldIds(item, libToFields, loadedAtlasIndex);
        if (fids.length) m.field = fids[0];
        if (item.sub) m.sub = "";
        m.q = item.sub || item.tags?.[0] || item.name.slice(0, 2);
        input.value = m.q;
        m.d = "discover";
        m.fview = "works";
        lookup();
      },
    });
  };

  /** 保存当前筛选组合（优先后端 act("saveFilter")，兜底 localStorage）。 */
  async function saveCurrentFilter() {
    const fid = m.field;
    const defaultName = [
      fid ? (fieldById[fid]?.name || fid) : "全部",
      m.media ? (MEDIA_TYPES.find(([k]) => k === m.media)?.[1] || m.media) : "",
      m.q || "",
      Object.values(m.dimPick).flat().slice(0, 2).join("+"),
    ].filter(Boolean).join(" · ").slice(0, 28) || "常用筛选";
    const name = window.prompt("给这个筛选组合起个名字：", defaultName);
    if (!name || !name.trim()) return;
    const payload = {
      name: name.trim(),
      field: m.field || "",
      dims: m.dimPick,
      q: m.q || "",
      media: m.media || "",
    };
    try {
      const res = await looks.act("saveFilter", payload);
      if (res?.savedFilters || res?.favorites) data.user = res;
      ctx.toast(`已保存筛选「${payload.name}」`);
    } catch {
      const local = loadLocalFilters();
      local.unshift({ id: `lf_${Date.now()}`, ...payload });
      saveLocalFilters(local.slice(0, 12));
      ctx.toast(`已本地保存筛选「${payload.name}」`);
    }
    renderFilterBar();
  }

  let wait = 0;
  input.oninput = () => {
    clearBtn.hidden = !input.value.trim();
    clearTimeout(wait);
    wait = setTimeout(lookup, 180);
  };
  v.cleanups.push(catchFiles(body, (files) => { carry.files = files; dialogs.add(v); }));

  // 密度滑块实时拖动
  body.addEventListener("input", (e) => {
    const searchEl = e.target.closest?.("[data-popsearch]");
    if (searchEl) {
      const k = searchEl.dataset.popsearch;
      if (popPortal && m.field) {
        const val = searchEl.value;
        popPortal.innerHTML = buildDimPopoverHtml(m.field, k, val);
        const refocused = popPortal.querySelector("[data-popsearch]");
        if (refocused) { refocused.focus(); refocused.setSelectionRange(val.length, val.length); }
      }
      return;
    }
    if (e.target.classList?.contains("lk-dens-range")) {
      applyDensity(Number(e.target.value));
    }
  });

  $(".lk-ask").onsubmit = async (e) => {
    e.preventDefault();
    if (m.d === "lab") return;
    const q = input.value.trim();
    clearTimeout(wait);
    if (!q) return input.focus();
    if (/^[sent]\d{3,5}$/i.test(q) && v.names[q.toUpperCase()]) return env.go({ id: q.toUpperCase() });
    try {
      m.q = q;
      [m.found] = await Promise.all([looks.act("recommend", { text: q, projectId: env.pid || "" }), lookup()]);
      drawFound(found, v);
      redraw();
      found.scrollIntoView({ block: "nearest" });
    } catch (err) {
      ctx.toast(err.message, true);
    }
  };

  const toggleArr = (k, x) => {
    m[k] = m[k].includes(x) ? m[k].filter((y) => y !== x) : [...m[k], x];
  };

  body.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const s = b.dataset;

    // 卡片级菜单开关
    if (s.cardmenu) {
      e.stopPropagation();
      const wrap = b.closest(".lk-card-menu-wrap");
      const menu = wrap?.querySelector(".lk-card-menu");
      if (!menu) return;
      const wasOpen = !menu.hidden;
      closeAllPopovers();
      menu.hidden = wasOpen;
      if (!wasOpen) openPopover = `cardmenu:${s.cardmenu}`;
      return;
    }

    // 轻量悬浮面板开关（Portal 定位，绝不被 overflow 裁切）
    if (s.pop) {
      e.stopPropagation();
      const key = s.pop;
      const isSame = openPopover === key;
      closeAllPopovers();
      if (!isSame) {
        if (key === "more-nav") {
          const navHtml = `<button type="button" data-a="want">我想要的效果</button>
            <button type="button" data-a="see-inline">直接看动态</button>
            <button type="button" data-a="taste">我的审美</button>
            <button type="button" data-a="recipes">已存配方</button>
            <button type="button" data-d="tech">技术索引</button>
            ${env.embedded ? "" : `<button type="button" data-a="plates">旧集锦</button>`}`;
          openPortalFor(key, b, navHtml, "lk-pop-nav");
        } else if (key.startsWith("dim:") && m.field) {
          openPortalFor(key, b, buildDimPopoverHtml(m.field, key.slice(4)), "lk-pop-dim");
          popPortal?.querySelector("input[type=search]")?.focus({ preventScroll: true });
        } else if (key === "cat" && m.field) {
          openPortalFor(key, b, buildCatPopoverHtml(m.field), "lk-pop-cat");
        }
      }
      return;
    }

    // 快速预览
    if (s.preview) {
      e.stopPropagation();
      showPreview(s.preview);
      return;
    }

    // 密度步进按钮
    if (s.dens) {
      applyDensity(savedColsNow() + Number(s.dens));
      return;
    }

    // 18 域横向导航直达切换（零跳转过渡页！）
    if ("field" in s) {
      closeAllPopovers();
      const next = s.field || "";
      m.d = "discover";
      m.g = "";
      m.l = "";
      m.s = "";
      m.v = "";
      m.w = "";
      m.field = next;
      m.sub = "";
      m.dimPick = {};
      m.fview = "works";
      m.shown = 0;
      m.found = null;
      found.replaceChildren();
      redraw();
      const el = scroller(body);
      if (el) el.scrollTop = 0;
      return;
    }

    // 维度值多选 OR
    if (s.dimval) {
      e.stopPropagation();
      const at = s.dimval.indexOf("::");
      const k = s.dimval.slice(0, at);
      const val = s.dimval.slice(at + 2);
      const cur = m.dimPick[k] || [];
      m.dimPick[k] = cur.includes(val) ? cur.filter((x) => x !== val) : [...cur, val];
      if (!m.dimPick[k].length) delete m.dimPick[k];
      m.shown = 0;
      redraw();
      // 保持当前维度悬浮框打开以便连续多选
      if (popPortal && m.field) {
        popPortal.innerHTML = buildDimPopoverHtml(m.field, k);
        popPortal.hidden = false;
        openPopover = `dim:${k}`;
        body.querySelector(`[data-pop="dim:${CSS.escape(k)}"]`)?.setAttribute("aria-expanded", "true");
      }
      return;
    }

    if (s.clearaxis) {
      e.stopPropagation();
      delete m.dimPick[s.clearaxis];
      m.shown = 0;
      redraw();
      return;
    }

    if (s.rmdim) {
      const at = s.rmdim.indexOf("::");
      const k = s.rmdim.slice(0, at);
      const val = s.rmdim.slice(at + 2);
      m.dimPick[k] = (m.dimPick[k] || []).filter((x) => x !== val);
      if (!m.dimPick[k].length) delete m.dimPick[k];
      m.shown = 0;
      redraw();
      return;
    }

    if ("picksub" in s) {
      closeAllPopovers();
      m.sub = m.sub === s.picksub ? "" : s.picksub;
      m.shown = 0;
      redraw();
      return;
    }

    if (s.fview) {
      m.fview = s.fview;
      m.shown = 0;
      redraw();
      return;
    }

    if ("media" in s) {
      m.media = s.media;
      m.shown = 0;
      redraw();
      return;
    }

    if (s.applysf) {
      const sf = savedFiltersOf(data).find((x) => x.id === s.applysf);
      if (sf) {
        m.d = "discover";
        m.field = sf.field || "";
        m.dimPick = sf.dims && typeof sf.dims === "object" ? JSON.parse(JSON.stringify(sf.dims)) : {};
        m.media = sf.media || "";
        m.q = sf.q || "";
        input.value = m.q;
        m.shown = 0;
        if (m.q) return lookup();
        redraw();
      }
      return;
    }

    if (s.dropsf) {
      e.stopPropagation();
      const id = s.dropsf;
      try {
        const res = await looks.act("dropFilter", { id });
        if (res?.savedFilters || res?.favorites) data.user = res;
      } catch {
        saveLocalFilters(loadLocalFilters().filter((x) => x.id !== id));
      }
      renderFilterBar();
      return;
    }

    if (s.similar) {
      closeAllPopovers();
      const item = v.names[s.similar];
      if (!item) return;
      const fids = getItemFieldIds(item, libToFields, loadedAtlasIndex);
      if (fids.length) m.field = fids[0];
      m.d = "discover";
      m.fview = "works";
      m.q = item.sub || item.tags?.[0] || item.name.slice(0, 2);
      input.value = m.q;
      lookup();
      return;
    }

    if (s.traits) {
      closeAllPopovers();
      showPreview(s.traits);
      return;
    }

    if (s.reuse) {
      closeAllPopovers();
      const item = v.names[s.reuse];
      if (!item) return;
      const c = coverOf(data, item);
      const url = c.pair ? (c.pair[1] || c.pair[0]) : (c.src || c.poster || "");
      if (url) {
        copy(ctx, location.origin + url, `已复制「${item.name}」原图链接`);
      } else {
        patchMix(item.kind === "style" ? { style: item.id } : { effect: item.id });
        ctx.toast(`已加入组合「${item.name}」`);
      }
      return;
    }

    if (s.open) {
      m.scroll = scroller(body)?.scrollTop || 0;
      m.focus = s.open;
      m.dims = (s.dims || "").split(",").filter(Boolean);
      return env.go({ id: s.open });
    }
    if (s.copy) {
      try {
        const r = await looks.act("prompt", { id: s.copy, kind: "main" });
        copy(ctx, r.text, `已复制「${v.names[s.copy].name}」的${data.promptNames[r.kind][0]}提示词`);
        looks.act("copied", { id: s.copy }).catch(() => {});
      } catch (x) {
        ctx.toast(x.message, true);
      }
      return;
    }
    if (s.fav) {
      const on = b.getAttribute("aria-pressed") !== "true";
      b.setAttribute("aria-pressed", String(on));
      try { data.user = await looks.act("favorite", { id: s.fav, on }); } catch (x) {
        b.setAttribute("aria-pressed", String(!on));
        ctx.toast(`没收藏成功：${x.message}`, true);
      }
      return;
    }
    if (s.cmp) {
      closeAllPopovers();
      const on = m.compare.includes(s.cmp);
      if (!on && m.compare.length > 2) return ctx.toast("最多同时对比三个");
      m.compare = on ? m.compare.filter((x) => x !== s.cmp) : [...m.compare, s.cmp];
      patchMix({});
      body.querySelectorAll(`[data-cmp="${CSS.escape(s.cmp)}"]`).forEach((x) => {
        x.setAttribute("aria-pressed", String(!on));
        if (x.closest(".lk-card-menu")) x.textContent = !on ? "移出对比" : "加入对比";
      });
      return;
    }
    if (s.tone) {
      m.tone = m.tone === s.tone ? "" : s.tone;
      m.shown = 0;
      redraw();
      return;
    }
    if (s.work) { m.scroll = scroller(body)?.scrollTop || 0; return env.go({ work: s.work }); }
    if ("w" in s) { Object.assign(m, { d: "craft", v: "want", w: s.w, g: "", l: "" }); found.replaceChildren(); m.found = null; redraw(); return; }
    if (s.feel) { const [n, x] = s.feel.split(":"); m.f = m.f.map((y, k) => (k === Number(n) ? (y === x ? "" : x) : y)); m.shown = 0; redraw(); return; }
    if (s.r) { m.scroll = scroller(body)?.scrollTop || 0; return env.go({ r: s.r }); }
    if (s.term || s.combo) { m.scroll = scroller(body)?.scrollTop || 0; m.focus = s.term || s.combo; return env.go(s.term ? { term: s.term } : { combo: s.combo }); }
    if (s.entry) { m.scroll = scroller(body)?.scrollTop || 0; m.focus = s.entry; return env.go({ entry: s.entry }); }
    if ("d" in s) {
      closeAllPopovers();
      env.plate = ""; m.found = null; found.replaceChildren();
      Object.assign(m, { d: s.d, g: "", l: "", s: "", v: "", w: "", field: s.d === "discover" ? m.field : "", shown: 0 });
      redraw();
      return;
    }
    if ("l" in s) { env.plate = ""; Object.assign(m, { l: s.l, s: "", shown: 0 }); redraw(); return; }
    if (s.task) { m.k = m.k === s.task ? "" : s.task; redraw(); return; }
    if (s.mark || s.unmark) {
      const x = s.mark || s.unmark, k = x.split(":")[0], now = m.marks.split(";").filter(Boolean);
      m.marks = (now.includes(x) ? now.filter((y) => y !== x) : [...now.filter((y) => y.split(":")[0] !== k), x]).join(";");
      return lookup();
    }
    if (s.on || s.off) {
      const [k, ...x] = (s.on || s.off).split(":");
      toggleArr(k, x.join(":"));
      redraw();
      return;
    }
    if (s.recipe) { const r = data.recipes.find((x) => x.id === s.recipe); loadSelection(r.selection); return ctx.toast(`已载入配方「${r.name}」`); }

    const a = s.a;
    if (a === "quickfav") { closeAllPopovers(); Object.assign(m, { d: "mine", l: "favorites", field: "", shown: 0 }); redraw(); return; }
    if (a === "toggleiso") { m.iso = m.iso === "1" ? "" : "1"; m.shown = 0; redraw(); return; }
    if (a === "resetfield") { m.dimPick = {}; m.sub = ""; m.media = ""; m.tone = ""; m.shown = 0; redraw(); return; }
    if (a === "savefilter") { saveCurrentFilter(); return; }
    if (a === "still") { setStill(!isStill()); draw(); return; }
    if (a === "more") { m.more = !m.more; b.setAttribute("aria-expanded", String(m.more)); renderMoreBox(); return; }
    if (a === "clear") {
      FILTERS.forEach(([k]) => { m[k] = []; });
      m.tone = ""; m.media = ""; m.sub = ""; m.dimPick = {}; m.iso = "";
      if (m.q || m.marks) { m.marks = ""; input.value = ""; return lookup(); }
      return redraw();
    }
    if (a === "want") { closeAllPopovers(); Object.assign(m, { d: "craft", v: "want", w: "", field: "" }); redraw(); return; }
    if (a === "see-inline") { closeAllPopovers(); Object.assign(m, { d: "craft", v: "see", field: "" }); redraw(); return; }
    if (a === "taste") { closeAllPopovers(); Object.assign(m, { d: "mine", l: "taste", field: "" }); redraw(); return; }
    if (a === "recipes") { closeAllPopovers(); Object.assign(m, { d: "mine", l: "recipes", field: "" }); redraw(); return; }
    if (a === "plates") { closeAllPopovers(); Object.assign(m, { d: "mine", l: "plates", field: "" }); redraw(); return; }
    if (a === "tasks") { m.allTasks = true; return drawTasks($(".lk-tasks"), v); }
    if (a === "nofacet") { m.f = ["", "", ""]; return redraw(); }
    if (a === "noq") { input.value = ""; return lookup(); }
    if (a === "retry") return draw();
    if (a === "see") return env.go({ see: 1 });
    if (a === "add") return dialogs.add(v);
    if (a === "asset") return dialogs.asset(v);
    if (a === "pending") return dialogs.pending(v);
    if (a === "cmp3") return env.go({ compare: s.ids });
  };

  body.onsubmit = (e) => {
    if (e.target.dataset.form === "task") { e.preventDefault(); submitTask(e.target, v); }
  };

  drawFound(found, v);
  draw();
  if (m.marks || m.q) lookup().then(restoreScroll);
  else setTimeout(restoreScroll, 0);

  function restoreScroll() {
    const s = scroller(body);
    if (m.scroll && s) s.scrollTop = m.scroll;
    if (m.focus) {
      body.querySelector(`[data-open="${m.focus}"], [data-entry="${m.focus}"], [data-term="${m.focus}"], [data-combo="${m.focus}"]`)?.focus({ preventScroll: true });
      m.focus = "";
    }
    m.scroll = 0;
  }
}

// ---------------------------------------------------------------- 通用条件
const LENGTH = [["m01:0-5", "5 秒以内"], ["m01:5-15", "5–15 秒"], ["m01:15-", "15 秒以上"]];
const sayMark = (x) => (x === "license:commercial" ? "确认可商用" : LENGTH.find(([k]) => k === x)?.[1] || x.split(":")[1].replace(/\|/g, "、"));
async function drawMarks(box) {
  const m = memory;
  if (!m.more) return;
  const f = (await catalog()).fields;
  if (!box.isConnected || box.querySelector("[data-mark]")) return;
  const b = (x, n) => `<button type="button" data-mark="${esc(x)}" aria-pressed="${m.marks.split(";").includes(x)}">${esc(n)}</button>`;
  box.insertAdjacentHTML(
    "beforeend",
    `<fieldset><legend>授权</legend>${b("license:commercial", "只看确认可商用")}</fieldset><fieldset><legend>片长</legend>${LENGTH.map(([k, n]) => b(k, n)).join("")}</fieldset>
    ${f.open.filter((x) => x.values).map((x) => `<fieldset><legend>${esc(x.name)}</legend>${x.values.filter((y) => x.counts[y]).map((y) => b(`${x.id}:${y}`, `${y}（${x.counts[y]}）`)).join("")}</fieldset>`).join("")}
    ${f.waiting.length ? `<p class="lk-fine">另有 ${f.waiting.length} 种条件暂未标注，先不提供筛选。</p>` : ""}`
  );
}

function drawFound(host, v) {
  const r = memory.found;
  if (!r) return host.replaceChildren();
  const films = r.items.map((i) => coverOf(v.data, v.names[i.id]));
  const canCompare = r.items.filter((i) => i.hasSample).map((i) => i.id);
  const quiet = matchMedia("(prefers-reduced-motion: reduce)").matches;
  host.innerHTML = `<div class="lk-heard">${(r.heard || []).map((h) => `<span>${esc(h)}</span>`).join("")}${r.excluded ? `<small>已排除 ${r.excluded} 种</small>` : ""}${r.unheard?.length ? `<small>未完全识别：${r.unheard.map((x) => `“${esc(x)}”`).join("、")}</small>` : ""}</div>
    ${r.message ? `<p class="lk-list-note">${esc(r.message)}</p>` : ""}
    <div class="lk-three">${r.items.map((i, n) => `<article>
      <button type="button" class="lk-play-area" data-open="${i.id}" data-dims="${(i.dims || []).join(",")}" aria-label="打开 ${esc(i.name)}">${films[n].type === "video" ? `<video muted loop playsinline${quiet ? "" : " autoplay"} src="${films[n].src}" poster="${films[n].poster}"></video>` : films[n].poster ? `<img src="${films[n].poster}" alt="">` : `<span class="lk-words-only">${esc(i.visual)}</span>`}</button>
      <h2><button type="button" data-open="${i.id}" data-dims="${(i.dims || []).join(",")}">${esc(i.name)}</button> <span class="mono">${i.id}</span> <small class="lk-tag">${esc(films[n].tag)}</small></h2>
      <p>${esc(i.why.join("；"))}。</p>
      <dl><dt>不同在</dt><dd>${esc(i.difference)}</dd>${i.conditions.length ? `<dt>前提</dt><dd>${esc(i.conditions.join("；"))}</dd>` : ""}${i.risks.length ? `<dt>要留意</dt><dd>${esc(i.risks.join("；"))}</dd>` : ""}<dt>制作成本</dt><dd>${esc(i.cost)}，${esc(i.costNote)}</dd></dl></article>`).join("")}</div>
    ${r.also?.length ? `<div class="lk-also"><h2>也可以单独借用</h2><ul>${r.also.map((i) => `<li><button type="button" data-open="${i.id}"><b>${esc(i.name)}</b> <span class="lk-tag">${KIND[i.kind]}</span><small>${esc(i.line)}${i.why?.length ? `。${esc(i.why[0])}` : ""}</small></button></li>`).join("")}</ul></div>` : ""}
    <p class="lk-fine">推荐由本机规则匹配。${canCompare.length > 1 ? `<button type="button" class="btn btn-sm" data-a="cmp3" data-ids="${canCompare.join(",")}">用同一段文案比较</button>` : ""}</p>`;
}
