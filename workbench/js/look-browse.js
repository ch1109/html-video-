/** 发现页：按领域和专业库逛、搜索、筛选、卡片操作。分类全部来自分类字典，加一个库不用改这里。 */
import { looks, esc } from "./look-api.js";
import { api } from "./api.js";
import { uiIcon } from "./icons.js";
import { patchMix, loadSelection } from "./look-mix.js";
import { catalog, drawHits, drawTasks, drawWays, submitTask, drawAudit } from "./look-catalog.js";
import { copy } from "./look-apply.js";
import { carry, catchFiles, drawLab } from "./research.js";
import { coverOf } from "./look-media.js";
import { drawOpen, drawSee, drawWant, drawWants } from "./look-open.js";
import { drawWall, setStill, isStill, stillButton } from "./look-wall.js";
import { drawAtlas } from "./look-atlas.js";
import { drawFront, FRONT } from "./look-front.js";
import { drawTaste } from "./look-taste.js";
import { bindPlateGallery, plateGallery } from "./plate-gallery.js";
import { openPromoteStyleModal, renderStyleDetail } from "./style-detail.js";

export const KIND = { style: "风格", effect: "动效", tech: "技术", craft: "手法" };
const MINE = [["favorites", "收藏"], ["research", "研究成果"], ["recent", "用过"], ["seen", "看过"], ["recipes", "配方"], ["taste", "我的审美"], ["own", "我收录的"], ["pending", "待整理"], ["plates", "旧集锦"]];
const FILTERS = [["kind", "类型"], ["mood", "气质"], ["content", "内容"], ["ready", "能看到什么"]];
const READY = { previewable: "完整样片", copyable: "可换文案", pictured: "图片、视频或声音示例", sketched: "动态示意", exported: "已验证能导出", specified: "规格完善" };
// 旧网址里的领域名。原来的九个去向并成了五个，按领域找的改成技法页里的分组
const OLD = { visual: { d: "craft", g: "visual" }, motion: { d: "craft", g: "motion" }, camera: { d: "craft", g: "camera" }, edit: { d: "craft", g: "edit" }, sound: { d: "craft", g: "sound" }, case: { d: "front", l: "X02" } };
const ALL = ["d", "g", "l", "s", "v", "w", "q", "k", "marks"];
// g 分组，v 看作品还是看做法（没选库时是技法的入口），w 想要的效果，f 三个条件，k 任务，marks 通用条件
const blank = () => ({ q: "", d: "discover", g: "", l: "", s: "", v: "", w: "", f: ["", "", ""], k: "", marks: "", tone: "", allTasks: false, kind: [], mood: [], content: [], ready: [], more: false, scroll: 0, focus: "", shown: 0, found: null, order: [] });
/** 清理内部演进代号后缀（如「（入口一）」），避免在正式界面露出研发草稿词。 */
const cleanName = (s) => String(s || "").replace(/[（(]入口[一二三四五六七八九十\d]+[）)]/g, "").trim();
/** 光学色系微点（14px 视觉色点 + 24×24px 透明点击热区，零内联 style，纯 CSS 类驱动）。 */
const TONE_SWATCHES = [
  ["warm", "is-warm", "暖橙暗青", ["暖", "橙", "金", "夕阳", "黄昏", "复古", "温暖", "棕", "红"]],
  ["cool", "is-cool", "冷青夜色", ["冷", "青", "蓝", "夜", "科技", "赛博", "霓虹", "冰"]],
  ["sand", "is-sand", "纸板暖砂", ["纸", "米", "砂", "胶片", "手绘", "水彩", "微缩", "木", "杂志"]],
  ["pastel", "is-pastel", "粉蓝高调", ["粉", "淡", "柔和", "清新", "明快", "高调", "治愈", "马卡龙"]],
  ["mono", "is-mono", "黑白硬影", ["黑白", "单色", "墨", "极简", "高反差", "线稿", "硬影", "克制"]],
];
// 换成 18 个领域以后，旧分组落到最接近的领域；V02 这类库编号照旧直接认
const MOVED = { visual: "02", motion: "07", camera: "11", edit: "13", sound: "17" };
export const memory = { ...blank(), compare: [], dims: [] };
/** 卡片浮层操作图标统一映射至权威 Lucide 图标库（16px、线宽 1.75）。 */
const CARD_ICONS = { copy: "copy", fav: "heart", cmp: "square-split-horizontal", peek: "play" };
const icon = (k) => uiIcon(CARD_ICONS[k], { size: 16 });

/** 条件写进网址，刷新、分享、返回都能还原。旧地址里的筛选照样认。 */
export function readParams(p) {
  if (p.plates) return Object.assign(memory, blank(), { d: "mine", l: "plates" });
  if (![...ALL, "f", ...FILTERS.map(([k]) => k)].some((k) => p[k])) return;
  const f = String(p.f || "").split("|");
  Object.assign(memory, Object.fromEntries(ALL.map((k) => [k, p[k] || ""])), { d: p.d || "discover", f: [0, 1, 2].map((n) => f[n] || "") }, OLD[p.d] && !p.l ? OLD[p.d] : {}, Object.fromEntries(FILTERS.map(([k]) => [k, String(p[k] || "").split(",").filter(Boolean)])));
}
export const params = () => Object.fromEntries([...ALL.map((k) => [k, k === "d" && memory.d === "discover" ? "" : memory[k]]), ["f", memory.f.some(Boolean) ? memory.f.join("|") : ""], ...FILTERS.map(([k]) => [k, memory[k].join(",")])].filter(([, x]) => x));

const scroller = (el) => { for (let n = el; n; n = n.parentElement) if (/(auto|scroll)/.test(getComputedStyle(n).overflowY)) return n; return null; };

/** 目录里的一个领域：去重机械后缀与内部入口编号，升级为编号化编辑室索引矩阵。 */
function fieldBox(x, r, num) {
  const to = x.atlas ? `data-g="${x.id}"` : !r.length ? `data-d="tech"` : r.length > 1 ? `data-g="${x.id}"` : `data-l="${r[0].code}"`, one = r.length === 1 && !x.atlas;
  const idx = /^\d+$/.test(String(x.id || "")) ? `<span class="lk-dir-idx tnum" aria-hidden="true">${esc(String(x.id).padStart(2, "0"))}</span>` : "";
  const count = !x.atlas && r.length ? `<span class="lk-dir-cnt tnum">${r.length} 库</span>` : "";
  return `<section class="lk-dir-card">${idx}<div class="lk-dir-head"><h2><button type="button" ${to}>${esc(cleanName(x.name))}</button></h2>${count}</div><p>${esc(x.say)}</p>${one || x.atlas ? "" : `<div class="lk-dir-subs">${r.map((y) => `<button type="button" data-l="${y.code}" title="${esc(y.say)}">${num(y)}</button>`).join("")}</div>`}</section>`;
}

export function discover(v, dialogs) {
  const { data, body, env, ctx } = v, m = memory, tax = data.taxonomy, libs = Object.fromEntries(tax.libs.map((x) => [x.code, x]));
  if (tax.fields) {
    if (m.d === "style") m.d = "craft";
    m.g = MOVED[m.g] || m.g;
    if (!tax.groups.some((x) => x.id === m.g)) m.g = "";
    if (m.g && !tax.libs.some((x) => x.group === m.g)) Object.assign(m, { d: "tech", g: "", l: "" }); // 还没有自己的库，先看技术索引
  }
  if (libs[m.l] && m.d !== "mine") Object.assign(m, { d: libs[m.l].domain, g: libs[m.l].domain === "craft" ? libs[m.l].group : "" });
  if (m.d !== "tech" && !tax.domains.some((x) => x.id === m.d)) Object.assign(m, { d: "discover", l: "", s: "" });
  const tally = {}, mates = {};
  data.items.forEach((i) => { if (i.lib) tally[i.lib] = (tally[i.lib] || 0) + 1; i.also.forEach((x) => { mates[x] = (mates[x] || 0) + 1; }); });
  body.innerHTML = `
    <header class="lk-head">
      <h1${env.embedded ? "" : ' class="u-sr-only"'}>${env.embedded ? esc(env.scopeLabel ? `给${env.scopeLabel}选风格` : "选风格与手法") : "创作灵感库"}</h1>
      <nav class="lk-domains" aria-label="去向">${tax.domains.filter((x) => x.id !== "mine").map((x) => `<button type="button" data-d="${x.id}" title="${esc(x.say)}">${esc(x.name)}</button>`).join("")}</nav>
      <div class="lk-head-tools">
        <form class="lk-ask" role="search">
          <label class="sr-only" for="lk-q">搜编号、名称或说法；也可以写一句想要什么、不要什么</label>
          ${uiIcon("search", { size: 14, className: "lk-search-ico" })}
          <input id="lk-q" autocomplete="off" maxlength="300" value="${esc(m.q)}" placeholder="搜索技法、编号或氛围…">
          <button class="lk-ask-go" type="submit">给我三个方向</button>
        </form>
        <div class="lk-top-acts">
          ${v.darkroomBtn ? v.darkroomBtn() : ""}
          <button type="button" class="btn btn-ghost btn-sm" data-d="mine" aria-pressed="${m.d === "mine"}">我的资产</button>
          <button type="button" class="btn btn-sm" data-a="add">＋ 收录</button>
          ${data.pending ? `<button type="button" class="btn btn-ghost btn-sm" data-a="pending">待确认 ${data.pending}</button>` : ""}
        </div>
      </div>
    </header>
    <div class="lk-stagebox-open"></div>
    <div class="lk-tasks"></div>
    <div class="lk-libs"></div>
    <section class="lk-found" aria-live="polite"></section>
    <div class="lk-filter">
      <div class="lk-quick-cats" role="group" aria-label="快速分类"></div>
      <div class="lk-conds"></div>
      <div class="lk-filter-right">
        <div class="lk-swatches lk-home-swatches" role="group" aria-label="色系筛选"></div>
        <output class="lk-count" aria-live="polite"></output>
        <span class="lk-stillbox"></span>
        <button type="button" class="btn btn-ghost btn-sm" data-a="more" aria-expanded="${m.more}" aria-controls="lk-more">更多筛选</button>
      </div>
    </div>
    <div class="lk-morebox" id="lk-more"${m.more ? "" : " hidden"}></div>
    <div class="lk-no-direct"></div>
    <div class="lk-hits"></div>
    <div class="lk-results"></div>`;
  const $ = (s) => body.querySelector(s), input = $("#lk-q"), out = $(".lk-results"), found = $(".lk-found");
  let hits = null, extra = null, seq = 0, stop = () => {}, closeOpen = () => {};
  v.cleanups.push(() => { stop(); closeOpen(); });

  const options = { kind: Object.entries(KIND).filter(([k]) => k !== "tech"), mood: data.moods.map((x) => [x, x]), content: data.contents.map((x) => [x, x]), ready: Object.entries(READY) };
  const match = {
    kind: (i, x) => i.kind === x, ready: (i, x) => i.states[x],
    mood: (i, x) => (i.facets.moods || []).includes(x) || i.tags.includes(x), content: (i, x) => (i.facets.contents || []).includes(x) || i.tags.includes(x),
  };
  /** 喜好只在逛的时候排先后；搜索听搜索的，自己的清单按时间。关掉就是原来的顺序。 */
  const tasted = () => data.taste?.on && data.taste.used.length > 0 && !hits && !["mine", "tech"].includes(m.d);
  const lean = (rows) => (tasted() ? [...rows].sort((a, b) => (data.taste.scores[b.id] || 0) - (data.taste.scores[a.id] || 0)) : rows);
  const toneKeys = () => TONE_SWATCHES.find(([id]) => id === m.tone)?.[3] || [];
  const matchTone = (i) => {
    if (!m.tone) return true;
    const bag = `${i.name} ${i.line || ""} ${(i.tags || []).join(" ")} ${(i.facets?.moods || []).join(" ")}`;
    return toneKeys().some((kw) => bag.includes(kw));
  };
  const pass = (i) => FILTERS.every(([k]) => !m[k].length || m[k].some((x) => match[k](i, x))) && matchTone(i);
  /** 当前去向里的条目。分两组：归在这里的，和只是有关联的。 */
  function scope() {
    const [main, side] = place();
    // 搜索时别处的结果也列出来，不让当前所在的库挡住更合适的
    return hits && m.d !== "discover" ? [main, hits.filter((i) => !main.includes(i) && pass(i))] : [lean(main), lean(side)];
  }
  function place() {
    const all = hits || data.items, own = (f) => all.filter((i) => f(i) && pass(i));
    if (m.d === "tech") return [all.filter((i) => i.kind === "tech"), []];
    if (m.d === "mine") {
      if (m.l === "own") return [own((i) => i.own), []];
      if (m.l === "pending") return [own((i) => i.pending), []];
      const ids = data.user[m.l || "favorites"] || [];
      return [own((i) => ids.includes(i.id)).sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)), []];
    }
    if (m.d === "discover") {
      const rows = own((i) => i.kind !== "tech"), rank = (i) => (data.samples[i.id] ? 0 : i.cover ? 1 : data.sketches[i.id]?.from === i.id ? 2 : 3);
      return [hits ? rows : rows.sort((a, b) => rank(a) - rank(b)), hits ? all.filter((i) => i.kind === "tech") : []];
    }
    const best = (rows) => (hits ? rows : rows.sort((a, b) => (b.grade === "applied") - (a.grade === "applied") || Boolean(data.samples[b.id]) - Boolean(data.samples[a.id])));
    const codes = m.l ? [m.l] : tax.libs.filter((x) => (m.g ? x.group === m.g : x.domain === m.d)).map((x) => x.code);
    return [best(own((i) => codes.includes(i.lib) && (!m.s || i.sub === m.s))), m.s ? [] : own((i) => !codes.includes(i.lib) && i.also.some((x) => codes.includes(x)))];
  }
  /** 策展画廊卡片：无框装裱、双图默认优先效果图（lessons.md 铁律）、文字外置零压图、悬停 Ghost 轻显控制。 */
  function card(i, span = 4, idx = 0) {
    const c = coverOf(data, i), fav = data.user.favorites.includes(i.id), cmp = m.compare.includes(i.id), n = esc(i.name);
    const hero = idx < 2 && (span === 7 || span === 5);
    const afterImg = c.pair ? (c.pair[1] || c.pair[0]) : c.poster;
    const pic = c.type === "none" ? `<span class="lk-words-only">${esc(i.line)}</span>` : c.type === "audio" ? `<span class="lk-wave" aria-hidden="true"></span>` : afterImg ? `<img src="${afterImg}" alt="" loading="lazy" decoding="async">` : `<span class="lk-words-only">${esc(i.line)}</span>`;
    const from = c.type === "none" ? "" : c.type === "audio" ? "试听" : c.pair ? "前后对照" : i.cover?.ai && !data.samples[i.id] ? "AI 图" : i.grade === "principle" ? "原理演示" : "";
    const metaTag = from ? `${i.id} · ${from}` : i.id;
    return `<li class="lk-card${hero ? " is-hero" : ""}" style="--span:${span}"><button type="button" class="lk-card-main" data-open="${i.id}"><span class="lk-pic"${c.type === "video" ? ` data-src="${c.src}"` : ""}>${pic}</span><span class="lk-cap"><span class="lk-cap-row"><b>${n}</b><i class="tnum">${esc(metaTag)}</i></span>${c.type === "none" ? "" : `<small>${esc(i.line)}</small>`}</span></button>
      <span class="lk-card-acts">${c.type === "video" && isStill() ? `<button type="button" data-peek aria-label="播放或停止 ${n}" title="播放或停止">${icon("peek")}</button>` : ""}<button type="button" data-copy="${i.id}" aria-label="复制 ${n} 的提示词" title="复制提示词">${icon("copy")}</button><button type="button" data-fav="${i.id}" aria-pressed="${fav}" aria-label="收藏 ${n}" title="收藏">${icon("fav")}</button><button type="button" data-cmp="${i.id}" aria-pressed="${cmp}" aria-label="加入对比 ${n}" title="加入对比">${icon("cmp")}</button></span></li>`;
  }
  v.open = (id) => { m.scroll = scroller(body)?.scrollTop || 0; m.focus = id; m.dims = []; env.go({ id }); };

  const isLib = () => Boolean(libs[m.l]) && m.d !== "mine";
  /** 专题、作品、热门、精选。最后一页是库里的案例拆解，照常当作品列。 */
  const inFront = () => m.d === "front" && !libs[m.l] && !m.q;
  const inLab = () => m.d === "lab" || (m.d === "mine" && m.l === "research");
  const inTaste = () => m.d === "mine" && m.l === "taste";
  /** 这个库现在看做法还是看作品。没有作品的库直接看做法。 */
  const ways = () => isLib() && (m.v === "ways" || m.v !== "works" && !tally[m.l]) && !m.q;
  const filtered = () => FILTERS.some(([k]) => m[k].length) || Boolean(m.marks) || Boolean(m.tone);
  /** 发现页什么都没选的时候，先放一段画面，再问想要什么。 */
  const atHome = () => m.d === "discover" && !m.q && !filtered() && !m.k && !m.found;
  /** 技法页没选库：三个入口。旧网址带着分组的，直接到专业名称。 */
  const door = () => (m.d === "craft" && !m.l && !m.q && !filtered() ? (["want", "see", "pro"].includes(m.v) ? m.v : m.g || tax.fields ? "pro" : "want") : "");
  const field = () => (m.d === "craft" && tax.fields?.find((x) => x.id === m.g)) || null;
  /** 重做过的领域用三种找法；选了“原来的做法和作品”，或带着旧条件来的，还看原来那页。 */
  const inAtlas = () => Boolean(field()?.atlas) && !m.q && !filtered() && !["works", "ways"].includes(m.v) && !/[\u4e00-\u9fff]/.test(m.s);
  function chrome() {
    body.querySelectorAll(".lk-domains [data-d]").forEach((x) => (x.dataset.d === m.d ? x.setAttribute("aria-current", "true") : x.removeAttribute("aria-current")));
    body.querySelectorAll(".lk-top-acts [data-d]").forEach((x) => x.setAttribute("aria-pressed", m.d === x.dataset.d));
    const own = tax.libs.filter((x) => (m.g ? x.group === m.g : x.domain === m.d)), chip = (k, x, n, on) => `<button type="button" data-${k}="${x}" aria-pressed="${on}">${n}</button>`;
    const num = (x) => `${esc(cleanName(x.name))} <small>${tally[x.code] || "仅做法"}</small>`, lib = libs[m.l] || (own.length === 1 && !["mine", "front"].includes(m.d) ? own[0] : null);
    if (lib && !m.l) m.l = lib.code;
    const doors = m.d === "craft" && !m.q && !field() ? `<div class="lk-doors" role="group" aria-label="怎么找">${(tax.fields ? [["pro", "按领域"], ["want", "我想要的效果"], ["see", "直接看"]] : [["want", "我想要的效果"], ["see", "直接看"], ["pro", "专业名称"]]).map(([k, n]) => chip("door", k, n, (door() || "pro") === k)).join("")}</div>` : "", pro = m.d !== "craft" || (door() || "pro") === "pro";
    const at = field(), groups = tax.fields ? (at && !m.q ? `<div class="at-field">${at.atlas && !inAtlas() ? `<button type="button" class="lk-back" data-g="${at.id}">${at.id === "01" ? "← 回到三种找法" : "← 回到新分类"}</button>` : `<button type="button" class="lk-back" data-g="">← 全部领域</button>`}<h2>${esc(cleanName(at.name))}</h2><p>${esc(at.say)}</p></div>` : "") : m.d === "craft" && pro ? `<div class="lk-tabs lk-groups" role="group" aria-label="领域">${chip("g", "", "全部", !m.g)}${tax.groups.map((x) => chip("g", x.id, esc(cleanName(x.name)), m.g === x.id)).join("")}</div>` : "";
    const tabs = m.d === "front" ? `<div class="lk-tabs" role="group" aria-label="看什么">${FRONT.map(([k, n]) => chip("l", k, n, m.l === k)).join("")}</div>` : !pro ? "" : m.d === "craft" && !m.g ? `<div class="lk-dir">${tax.groups.map((x) => { const r = own.filter((y) => y.group === x.id); return tax.fields ? fieldBox(x, r, num) : r.length ? `<section class="lk-dir-card"><h2>${esc(cleanName(x.name))}</h2>${r.map((y) => `<button type="button" data-l="${y.code}" title="${esc(y.say)}">${num(y)}</button>`).join("")}</section>` : ""; }).join("")}</div>`
      : own.length > 1 ? `<div class="lk-tabs">${chip("l", "", "全部", !m.l)}${own.map((x) => chip("l", x.code, num(x), m.l === x.code)).join("")}</div>` : "";
    const about = lib && !inAtlas() ? `<div class="lk-libhead"><p class="lk-libsay">${esc(lib.say)}</p><div class="lk-tabs" role="group" aria-label="看什么">${chip("v", "works", "看作品", !ways())}${chip("v", "ways", "看做法", ways())}</div></div>${ways() ? "" : `<div class="lk-subs">${lib.subs.filter((x) => data.items.some((i) => i.lib === lib.code && i.sub === x)).map((x) => chip("s", esc(x), esc(x), m.s === x)).join("")}</div>`}` : "";
    const todoAtlas = tax.fields ? tax.fields.filter((f) => !f.atlas) : [];
    $(".lk-libs").innerHTML = m.d === "mine" ? `<div class="lk-tabs">${MINE.filter(([k]) => !env.embedded || k !== "plates").map(([k, n]) => chip("l", k, n, (m.l || "favorites") === k)).join("")}</div>` : own.length ? doors + groups + tabs + about + (m.d === "craft" && door() === "pro" && !m.g ? `${todoAtlas.length ? `<p class="lk-gap">尚有 ${todoAtlas.length} 个领域使用基础分类，其余已升级为多维图谱。</p>` : ""}<p class="lk-gap">做视频会用到的软件和代码技术，另外放在<button type="button" class="lk-link" data-d="tech">技术索引</button></p><details class="lk-audit"><summary>这套分类够不够用</summary><div></div></details>` : "") : "";
    const au = $(".lk-libs .lk-audit");
    if (au) au.ontoggle = () => { if (au.open && !au.dataset.on) { au.dataset.on = ""; drawAudit(au.querySelector("div")); } };
    const on = FILTERS.flatMap(([k]) => m[k].map((x) => [k, x, options[k].find(([y]) => y === x)?.[1] || x]));
    const showQuick = m.d === "discover" && !m.q;
    const quickBox = $(".lk-quick-cats"), swatchBox = $(".lk-home-swatches");
    if (quickBox) {
      quickBox.hidden = !showQuick;
      if (showQuick) {
        const isAll = !m.kind.length && !m.ready.length && !m.tone;
        quickBox.innerHTML = [
          ["all", "全部精选", isAll],
          ["kind:style", "视觉风格", m.kind.length === 1 && m.kind[0] === "style" && !m.ready.length],
          ["kind:effect", "动态动效", m.kind.length === 1 && m.kind[0] === "effect" && !m.ready.length],
          ["kind:craft", "手法与调色", m.kind.length === 1 && m.kind[0] === "craft" && !m.ready.length],
          ["ready:previewable", "完整样片", m.ready.includes("previewable") && !m.kind.length],
        ].map(([val, lbl, act]) => `<button type="button" class="lk-filter-link${act ? " is-active" : ""}" data-qcat="${val}" aria-pressed="${act}">${lbl}</button>`).join("");
      }
    }
    if (swatchBox) {
      swatchBox.hidden = !showQuick;
      if (showQuick) {
        swatchBox.innerHTML = `<span>色系</span>${TONE_SWATCHES.map(([id, cls, lbl]) => {
          const act = m.tone === id;
          return `<button type="button" class="lk-swatch-btn${act ? " is-active" : ""}" data-tone="${id}" aria-pressed="${act}" aria-label="按${lbl}色系筛选" title="${lbl}"><span class="lk-swatch-dot ${cls}" aria-hidden="true"></span></button>`;
        }).join("")}`;
      }
    }
    const toneName = TONE_SWATCHES.find(([id]) => id === m.tone)?.[2] || "";
    $(".lk-conds").innerHTML = on.map(([k, x, n]) => `<span class="lk-chip">${esc(n)}<button type="button" data-off="${k}:${esc(x)}" aria-label="去掉条件 ${esc(n)}">×</button></span>`).join("") + (toneName ? `<span class="lk-chip">色系：${esc(toneName)}<button type="button" data-tone="${esc(m.tone)}" aria-label="去掉色系 ${esc(toneName)}">×</button></span>` : "") + (on.length + (toneName ? 1 : 0) > 1 ? `<button type="button" class="lk-link" data-a="clear">全部清空</button>` : "");
    $(".lk-morebox").innerHTML = FILTERS.map(([k, n]) => `<fieldset><legend>${n}</legend>${options[k].map(([x, y]) => `<button type="button" data-on="${k}:${esc(x)}" aria-pressed="${m[k].includes(x)}">${esc(y)}</button>`).join("")}</fieldset>`).join("");
    if (m.marks) $(".lk-conds").insertAdjacentHTML("beforeend", m.marks.split(";").map((x) => `<span class="lk-chip">${esc(sayMark(x))}<button type="button" data-unmark="${esc(x)}" aria-label="去掉条件 ${esc(sayMark(x))}">×</button></span>`).join(""));
    drawMarks($(".lk-morebox"));
    const plain = (m.d === "mine" && ["recipes", "plates"].includes(m.l)) || m.d === "tech";
    $(".lk-filter").hidden = ways() || inAtlas() || inLab() || inFront() || inTaste() || ["want", "see", "pro"].includes(door());
    $(".lk-stillbox").innerHTML = stillButton();
    input.placeholder = m.d === "lab" ? "在我的研究室里找，可以用当时写的话" : "搜索技法、编号或氛围…";
    $(".lk-ask button").hidden = m.d === "lab";
    $("[data-a=more]").hidden = plain || door() === "see"; $(".lk-morebox").hidden = plain || !m.more || Boolean(door()) || inAtlas();
  }
  const none = () => {
    if (m.q) return ["没有找到。换个说法，或者把整句话交给“给我三个方向”。", `<button type="button" class="btn" data-a="noq">清掉搜索</button>`];
    if (FILTERS.some(([k]) => m[k].length)) return ["这几个条件加起来没有内容，去掉一个试试。", `<button type="button" class="btn" data-a="clear">清空条件</button>`];
    if (m.d === "mine") return [{ favorites: "还没有收藏。在任意一张卡片上点心形就会出现在这里。", recent: "还没有用过。应用到作品后会记在这里。", seen: "还没有看过的记录。", own: "还没有自己收录的内容。", pending: "没有待整理的条目。" }[m.l || "favorites"], m.l === "own" ? `<button type="button" class="btn" data-a="asset">写一条</button>` : ""];
    return ["这里还没有收录内容。", `<button type="button" class="btn" data-a="add">收录一条</button>`];
  };
  /** 要等数据的页面各用一个新容器：人已经切走了，晚到的内容就写不进眼前这一页。 */
  const room = () => { const d = document.createElement("div"); out.replaceChildren(d); return d; };
  function draw() {
    stop(); stop = () => {}; chrome();
    const count = $(".lk-count"), top = $(".lk-stagebox-open"), way = door(), noDirectBox = $(".lk-no-direct");
    count.textContent = "";
    noDirectBox.replaceChildren();
    if (atHome() && !env.embedded) {
      if (!top.firstChild) { const a = document.createElement("div"), b = document.createElement("div"); top.replaceChildren(a, b); drawOpen(a, v).then((f) => { if (a.isConnected) closeOpen = f; else f(); }); drawWants(b, v); }
    } else { closeOpen(); closeOpen = () => {}; top.replaceChildren(); }
    m.k && way !== "want" ? drawTasks($(".lk-tasks"), v) : $(".lk-tasks").replaceChildren();
    if (way) $(".lk-hits").replaceChildren();
    if (way === "want" || way === "see") {
      const at = room();
      if (way === "want" && !m.w) { m.order = []; return drawWants(at, v, "").then(() => { const d = document.createElement("div"); at.append(d); drawTasks(d, v); }); }
      return (way === "see" ? drawSee(at, v, card) : drawWant(at, v, m.w, card)).then((f) => { if (at.isConnected) stop = f; else f(); }).catch((e) => ctx.toast(e.message, true));
    }
    if (way === "pro" && !m.g) { m.order = []; return out.replaceChildren(); }
    if (inAtlas()) { m.order = []; $(".lk-hits").replaceChildren(); v.atlasStop = null; const at = room(); stop = () => v.atlasStop?.(); return drawAtlas(at, v, m, sync).then((f) => { if (at.isConnected) v.atlasStop = f; else f(); }).catch((e) => ctx.toast(e.message, true)); }
    if (inLab()) { m.order = []; $(".lk-hits").replaceChildren(); return drawLab(room(), v, m.d === "lab" ? { view: m.s || "all", q: m.q } : { view: "usable", q: m.q, bare: true }); }
    if (inFront()) { m.order = []; $(".lk-hits").replaceChildren(); const at = room(); return drawFront(at, v, m.l).then((f) => { if (at.isConnected) stop = f; else f(); }); }
    if (inTaste()) { m.order = []; $(".lk-hits").replaceChildren(); const at = room(); return drawTaste(at, v).then((f) => { if (at.isConnected) stop = f; else f(); }); }
    if (ways()) { $(".lk-hits").replaceChildren(); m.order = []; return drawWays(room(), v, m.l).catch((e) => ctx.toast(e.message, true)); }
    if (m.d === "mine" && m.l === "plates") { $(".lk-hits").replaceChildren(); return plates(); }
    if (m.d === "mine" && m.l === "recipes") {
      $(".lk-hits").replaceChildren();
      count.textContent = `${data.recipes.length} 个配方`;
      out.innerHTML = data.recipes.length ? `<ul class="lk-recipes">${data.recipes.map((r) => `<li><b>${esc(r.name)}</b><small>${esc(r.note || "")}</small><button type="button" class="btn btn-sm" data-recipe="${esc(r.id)}">载入到组合</button></li>`).join("")}</ul>` : `<div class="lk-none"><p>还没有配方。把几条组合起来，在“看看会改什么”里存成配方，下次可以直接用。</p></div>`;
      return;
    }
    const [main, side] = scope(), full = main.filter((i) => data.samples[i.id]).length, ai = main.filter((i) => i.cover?.ai).length;
    const hasRefHits = Boolean(m.q && hits && extra && (extra.entries?.length || extra.terms?.length || extra.research?.length || (extra.oldNames || []).some((x) => !x.entry)));
    const emptyDirectWithRefs = Boolean(m.q && !main.length && !side.length && hasRefHits);
    drawHits($(".lk-hits"), v, m.q && hits ? extra : null, { nearOnly: emptyDirectWithRefs });
    count.textContent = atHome() ? "" : [emptyDirectWithRefs ? "0 条直接匹配作品" : `${main.length} 条`, full && `${full} 条有完整样片`, ai && `${ai} 条有 AI 示例`, extra?.unknown && `${extra.unknown} 条没有标注，没有列出来`].filter(Boolean).join("，");
    if (tasted() && main.length) count.insertAdjacentHTML("beforeend", `<span class="lk-lean">按你的喜好排：${data.taste.used.map(esc).join("、")} <button type="button" class="lk-link" data-a="taste">改</button></span>`);
    m.order = [...main, ...side].map((i) => i.id);
    const [text, act] = main.length || side.length ? ["", ""] : none();
    if (emptyDirectWithRefs) {
      // 无直接作品命中但存在相近概念/词条召回时，将未命中提示前置，与下方参考分区清晰隔离
      noDirectBox.innerHTML = `<div class="lk-none lk-none-compact"><p>未找到直接匹配的作品或风格条目。换个说法，或者把整句话交给“给我三个方向”。</p><button type="button" class="btn btn-sm" data-a="noq">清掉搜索</button></div>`;
    }
    if (m.d === "mine" && m.l === "own" && main.length) count.insertAdjacentHTML("beforeend", ` <button type="button" class="lk-link" data-a="asset">再写一条</button>`);
    // 随便逛的时候只放看得见的；只有示意和只有文字的收在后面，要看再展开。搜索和自己的清单全列
    const browse = !hits && !filtered() && (m.d === "discover" || m.d === "style" && !m.l), bare = browse && m.v !== "all" ? main.filter((i) => i.grade !== "applied") : [], show = bare.length ? main.filter((i) => i.grade === "applied") : main;
    if (browse && show.length) m.order = show.map((i) => i.id);
    out.replaceChildren();
    const halts = [], put = (rows, mem) => { const d = document.createElement("div"); out.append(d); halts.push(drawWall(d, rows, card, mem)); };
    if (show.length) { if (atHome()) out.insertAdjacentHTML("beforeend", `<h2 class="lk-sideh">效果墙</h2>`); put(show, m); }
    else if (side.length && m.d !== "discover") out.insertAdjacentHTML("beforeend", `<p class="lk-none">${hits ? "这里没有找到。" : "还没有专门收录，先看看有关联的。"}</p>`);
    if (bare.length) out.insertAdjacentHTML("beforeend", `<p class="lk-gap">还有 ${bare.length} 个只有简单示意或文字，没放进来。<button type="button" class="lk-link" data-v="all">也放出来</button></p>`);
    if (side.length) { out.insertAdjacentHTML("beforeend", `<h2 class="lk-sideh">${m.d === "discover" ? "相关技术" : hits ? "其他地方也有" : "归在别处，但也用得上"}</h2>`); put(side, {}); }
    if (text && !emptyDirectWithRefs) out.insertAdjacentHTML("beforeend", `<div class="lk-none"><p>${text}</p>${act}</div>`);
    stop = () => halts.forEach((f) => f());
  }
  /** 旧集锦：另一套画法的 30 张试样，整块搬来，按需才加载。 */
  async function plates() {
    $(".lk-count").textContent = "30 款旧版试样";
    out.innerHTML = `<div class="loading-state">正在打开旧集锦…</div>`;
    let styles;
    try { styles = (await api.listStyles()).styles || []; } catch (e) { out.innerHTML = `<div class="lk-none"><p>旧集锦没能打开：${esc(e.message)}</p><button type="button" class="btn" data-a="retry">重试</button></div>`; return; }
    if (!body.isConnected || m.l !== "plates") return;
    out.innerHTML = `<p class="lk-list-note">这些是早期做的试样，可以直接拿来开新片。与新条目的对应关系还没经你确认。</p>${plateGallery(styles)}`;
    bindPlateGallery(out, ctx, styles, renderStyleDetail, (st) => openPromoteStyleModal(ctx, st, plates));
    const old = env.plate && out.querySelector(`#style-card-${CSS.escape(env.plate)}`);
    if (old) { old.scrollIntoView({ block: "center" }); old.focus({ preventScroll: true }); }
  }
  const sync = () => env.sync?.(params());
  const redraw = () => { sync(); draw(); };
  async function lookup() {
    const q = input.value.trim(), n = ++seq;
    m.q = input.value.trim(); sync();
    if (inLab()) return draw();
    // 短词、编号、整句大白话都边输边找；“给我三个方向”是再进一步，由系统挑好并说理由
    if (!q) { m.found = null; found.replaceChildren(); }
    if (!q && !m.marks) { hits = extra = null; return draw(); }
    try {
      const r = await looks.list({ q, marks: m.marks, lite: 1 });
      if (n !== seq || !body.isConnected) return;
      if (r.hits.some((i) => !v.names[i])) { // 打开页面以后才新增的，补取一次
        Object.assign(data, await looks.list({ pid: env.pid })); data.items.forEach((i) => { v.names[i.id] = i; });
        if (n !== seq || !body.isConnected) return;
      }
      hits = r.hits.map((i) => v.names[i]).filter(Boolean); extra = r;
      redraw();
    } catch (e) { ctx.toast(e.message, true); }
  }
  /** 换了内容类别，只对这类内容说过的喜好要跟着换。 */
  async function retaste() {
    const at = m.content.join();
    try { const r = await looks.act("taste", { do: "rank", projectId: env.pid || "", contents: m.content }); if (body.isConnected && at === m.content.join()) { data.taste = r; draw(); } } catch { /* 排序用旧的，不挡着筛选 */ }
  }
  let wait = 0;
  input.oninput = () => { clearTimeout(wait); wait = setTimeout(lookup, 180); };
  v.cleanups.push(catchFiles(body, (files) => { carry.files = files; dialogs.add(v); }));
  $(".lk-ask").onsubmit = async (e) => {
    e.preventDefault();
    if (inLab()) return;
    const q = input.value.trim();
    clearTimeout(wait);
    if (!q) return input.focus();
    if (/^[sent]\d{3,5}$/i.test(q) && v.names[q.toUpperCase()]) return env.go({ id: q.toUpperCase() });
    try { m.q = q; [m.found] = await Promise.all([looks.act("recommend", { text: q, projectId: env.pid || "" }), lookup()]); drawFound(found, v); redraw(); found.scrollIntoView({ block: "nearest" }); } catch (err) { ctx.toast(err.message, true); }
  };
  const toggle = (k, x) => { m[k] = m[k].includes(x) ? m[k].filter((y) => y !== x) : [...m[k], x]; };
  body.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const s = b.dataset;
    if (s.open) { m.scroll = scroller(body)?.scrollTop || 0; m.focus = s.open; m.dims = (s.dims || "").split(",").filter(Boolean); return env.go({ id: s.open }); }
    if (s.copy) { try { const r = await looks.act("prompt", { id: s.copy, kind: "main" }); copy(ctx, r.text, `已复制「${v.names[s.copy].name}」的${data.promptNames[r.kind][0]}提示词`); looks.act("copied", { id: s.copy }).catch(() => {}); } catch (x) { ctx.toast(x.message, true); } return; }
    if (s.fav) {
      const on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", on);
      try { data.user = await looks.act("favorite", { id: s.fav, on }); } catch (x) { b.setAttribute("aria-pressed", !on); ctx.toast(`没收藏成功：${x.message}`, true); }
      return;
    }
    if (s.cmp) { const on = m.compare.includes(s.cmp); if (!on && m.compare.length > 2) return ctx.toast("最多同时对比三个"); m.compare = on ? m.compare.filter((x) => x !== s.cmp) : [...m.compare, s.cmp]; patchMix({}); body.querySelectorAll(`[data-cmp="${s.cmp}"]`).forEach((x) => x.setAttribute("aria-pressed", !on)); return; }
    const fresh = { l: "", s: "", v: "", w: "", f: ["", "", ""], k: "", tone: "", shown: 0 };
    if (s.qcat) {
      if (s.qcat === "all") { m.kind = []; m.ready = []; m.tone = ""; }
      else {
        const [k, val] = s.qcat.split(":");
        m.kind = k === "kind" ? [val] : [];
        m.ready = k === "ready" ? [val] : [];
      }
      m.shown = 0; redraw();
      return body.querySelector(`[data-qcat="${CSS.escape(s.qcat)}"]`)?.focus({ preventScroll: true });
    }
    if (s.tone) {
      m.tone = m.tone === s.tone ? "" : s.tone;
      m.shown = 0; redraw();
      return body.querySelector(`[data-tone="${CSS.escape(s.tone)}"]`)?.focus({ preventScroll: true });
    }
    if (s.work) { m.scroll = scroller(body)?.scrollTop || 0; return env.go({ work: s.work }); }
    if ("w" in s) { Object.assign(m, fresh, { d: "craft", g: "", v: "want", w: s.w }); found.replaceChildren(); m.found = null; redraw(); const el = scroller(body); if (el) el.scrollTop = 0; return body.querySelector(s.w ? "[data-w=\"\"]" : "[data-w]")?.focus({ preventScroll: true }); }
    if (s.door) { Object.assign(m, fresh, { v: s.door, g: "" }); redraw(); return body.querySelector(`[data-door="${s.door}"]`)?.focus(); }
    if (s.feel) { const [n, x] = s.feel.split(":"); m.f = m.f.map((y, k) => (k === Number(n) ? (y === x ? "" : x) : y)); m.shown = 0; redraw(); setTimeout(() => body.querySelector(`[data-feel="${CSS.escape(s.feel)}"]`)?.focus({ preventScroll: true }), 60); return; }
    if (s.r) { m.scroll = scroller(body)?.scrollTop || 0; return env.go({ r: s.r }); }
    if (s.term || s.combo) { m.scroll = scroller(body)?.scrollTop || 0; m.focus = s.term || s.combo; return env.go(s.term ? { term: s.term } : { combo: s.combo }); }
    if (s.entry) { m.scroll = scroller(body)?.scrollTop || 0; m.focus = s.entry; return env.go({ entry: s.entry }); }
    if ("d" in s) { env.plate = ""; m.found = null; found.replaceChildren(); Object.assign(m, fresh, { d: ["tech", "mine"].includes(s.d) && m.d === s.d ? "discover" : s.d, g: "" }); return redraw(); }
    if ("g" in s) { Object.assign(m, fresh, { g: s.g }); redraw(); return body.querySelector(`[data-g="${s.g}"]`)?.focus(); }
    if (s.v) { m.v = s.v; m.shown = 0; redraw(); return body.querySelector(`[data-v="${s.v}"]`)?.focus(); }
    if (s.task) { m.k = m.k === s.task ? "" : s.task; redraw(); return; }
    if (s.mark || s.unmark) { const x = s.mark || s.unmark, k = x.split(":")[0], now = m.marks.split(";").filter(Boolean); m.marks = (now.includes(x) ? now.filter((y) => y !== x) : [...now.filter((y) => y.split(":")[0] !== k), x]).join(";"); return lookup(); }
    if ("l" in s) { env.plate = ""; Object.assign(m, fresh, { l: s.l }, m.d === "craft" && libs[s.l] ? { g: libs[s.l].group } : {}); redraw(); return body.querySelector(`[data-l="${s.l}"]`)?.focus(); }
    if ("s" in s) { m.s = m.s === s.s ? "" : s.s; redraw(); return body.querySelector(`[data-s="${CSS.escape(s.s)}"]`)?.focus(); }
    if (s.on || s.off) { const [k, ...x] = (s.on || s.off).split(":"); toggle(k, x.join(":")); redraw(); if (k === "content") retaste(); return (s.on ? body.querySelector(`[data-on="${CSS.escape(s.on)}"]`) : $("[data-a=more]"))?.focus(); }
    if (s.recipe) { const r = data.recipes.find((x) => x.id === s.recipe); loadSelection(r.selection); return ctx.toast(`已载入配方「${r.name}」`); }
    const a = s.a;
    if (a === "still") { setStill(!isStill()); draw(); return $("[data-a=still]")?.focus(); }
    if (a === "more") { m.more = !m.more; b.setAttribute("aria-expanded", m.more); return chrome(); }
    if (a === "clear") { FILTERS.forEach(([k]) => { m[k] = []; }); m.tone = ""; if (m.marks) { m.marks = ""; return lookup(); } return redraw(); }
    if (a === "tasks") { m.allTasks = true; return drawTasks($(".lk-taskbar")?.parentElement || $(".lk-tasks"), v); }
    if (a === "nofacet") { m.f = ["", "", ""]; return redraw(); }
    if (a === "noq") { input.value = ""; return lookup(); }
    if (a === "retry") return draw();
    if (a === "taste") { Object.assign(m, fresh, { d: "mine", l: "taste", g: "" }); redraw(); return body.querySelector("[data-l=taste]")?.focus(); }
    if (a === "see") return env.go({ see: 1 });
    if (a === "add") return dialogs.add(v);
    if (a === "asset") return dialogs.asset(v);
    if (a === "pending") return dialogs.pending(v);
    if (a === "cmp3") return env.go({ compare: s.ids });
  };
  body.onsubmit = (e) => { if (e.target.dataset.form === "task") { e.preventDefault(); submitTask(e.target, v); } };
  body.onchange = (e) => { const n = e.target.dataset.facet; if (n) { m.f = m.f.map((x, k) => (k === Number(n) ? e.target.value : x)); sync(); draw(); setTimeout(() => body.querySelector(`[data-facet="${n}"]`)?.focus(), 60); } };
  drawFound(found, v);
  const drawn = draw();
  if (m.marks || m.q) lookup().then(back); else if (inAtlas()) drawn.then(back); else setTimeout(back, ways() ? 80 : 0);
  function back() { // 从详情回来：回到原来的位置和那张卡片
    const s = scroller(body); if (m.scroll && s) s.scrollTop = m.scroll;
    if (m.focus) { body.querySelector(`[data-open="${m.focus}"], [data-entry="${m.focus}"], [data-term="${m.focus}"], [data-combo="${m.focus}"]`)?.focus({ preventScroll: true }); m.focus = ""; }
    m.scroll = 0;
  }
}

// ---------------------------------------------------------------- 通用条件：没有标注的不算符合，也不算不符合
const LENGTH = [["m01:0-5", "5 秒以内"], ["m01:5-15", "5–15 秒"], ["m01:15-", "15 秒以上"]];
const sayMark = (x) => (x === "license:commercial" ? "确认可商用" : LENGTH.find(([k]) => k === x)?.[1] || x.split(":")[1].replace(/\|/g, "、"));
async function drawMarks(box) {
  const m = memory;
  if (!m.more) return;
  const f = (await catalog()).fields;
  if (!box.isConnected || box.querySelector("[data-mark]")) return;
  const b = (x, n) => `<button type="button" data-mark="${esc(x)}" aria-pressed="${m.marks.split(";").includes(x)}">${esc(n)}</button>`;
  box.insertAdjacentHTML("beforeend", `<fieldset><legend>授权</legend>${b("license:commercial", "只看确认可商用")}</fieldset><fieldset><legend>片长</legend>${LENGTH.map(([k, n]) => b(k, n)).join("")}</fieldset>
    ${f.open.filter((x) => x.values).map((x) => `<fieldset><legend>${esc(x.name)}</legend>${x.values.filter((y) => x.counts[y]).map((y) => b(`${x.id}:${y}`, `${y}（${x.counts[y]}）`)).join("")}</fieldset>`).join("")}
    ${f.waiting.length ? `<p class="lk-fine">另有 ${f.waiting.length} 种条件（${f.waiting.slice(0, 6).map(esc).join("、")}等）还没有标注，所以先不提供筛选。</p>` : ""}`);
}

function drawFound(host, v) {
  const r = memory.found;
  if (!r) return host.replaceChildren();
  const films = r.items.map((i) => coverOf(v.data, v.names[i.id])), canCompare = r.items.filter((i) => i.hasSample).map((i) => i.id);
  const quiet = matchMedia("(prefers-reduced-motion: reduce)").matches;
  host.innerHTML = `<div class="lk-heard">${(r.heard || []).map((h) => `<span>${esc(h)}</span>`).join("")}${r.excluded ? `<small>按“不要”排除了 ${r.excluded} 种</small>` : ""}${r.unheard?.length ? `<small>这几句没把握听懂，换个说法会更准：${r.unheard.map((x) => `“${esc(x)}”`).join("、")}</small>` : ""}</div>
    ${r.message ? `<p class="lk-list-note">${esc(r.message)}</p>` : ""}
    <div class="lk-three">${r.items.map((i, n) => `<article>
      <button type="button" class="lk-play-area" data-open="${i.id}" data-dims="${(i.dims || []).join(",")}" aria-label="打开 ${esc(i.name)}">${films[n].type === "video" ? `<video muted loop playsinline${quiet ? "" : " autoplay"} src="${films[n].src}" poster="${films[n].poster}"></video>` : films[n].poster ? `<img src="${films[n].poster}" alt="">` : `<span class="lk-words-only">${esc(i.visual)}</span>`}</button>
      <h2><button type="button" data-open="${i.id}" data-dims="${(i.dims || []).join(",")}">${esc(i.name)}</button> <span class="mono">${i.id}</span> <small class="lk-tag">${esc(films[n].tag)}</small></h2>
      <p>${esc(i.why.join("；"))}。</p>
      <dl><dt>不同在</dt><dd>${esc(i.difference)}</dd>${i.conditions.length ? `<dt>前提</dt><dd>${esc(i.conditions.join("；"))}</dd>` : ""}${i.risks.length ? `<dt>要留意</dt><dd>${esc(i.risks.join("；"))}</dd>` : ""}<dt>制作成本</dt><dd>${esc(i.cost)}，${esc(i.costNote)}</dd></dl></article>`).join("")}</div>
    ${r.also?.length ? `<div class="lk-also"><h2>也可以单独借用</h2><ul>${r.also.map((i) => `<li><button type="button" data-open="${i.id}"><b>${esc(i.name)}</b> <span class="lk-tag">${KIND[i.kind]}</span><small>${esc(i.line)}${i.why?.length ? `。${esc(i.why[0])}` : ""}</small></button></li>`).join("")}</ul></div>` : ""}
    <p class="lk-fine">推荐由本机规则按标签匹配，标签来自 AI 推断，未逐条经人确认。${canCompare.length > 1 ? `<button type="button" class="btn btn-sm" data-a="cmp3" data-ids="${canCompare.join(",")}">用同一段文案比较</button>` : ""}</p>`;
}
