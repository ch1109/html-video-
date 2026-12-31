/** 创作灵感库真实比例瀑布流引擎：最短列平衡、零 CLS 预留、3–8 列密度切换、防同质化打散与懒加载。 */
import { hoverPlay } from "./look-media.js";

export const MAX_LIVE = 6;
const STILL_KEY = "avs.look.still";
const COLS_KEY = "avs.looks.cols";
const stepFor = (cols) => Math.max(24, Math.max(2, cols) * 9);
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
let stopped = null;

/** 记忆每张图片加载后的真实宽高比，返回列表时无需重新探测即可零跳动占位。 */
const ratioCache = new Map();

export const isStill = () => {
  if (stopped === null) {
    try { stopped = localStorage.getItem(STILL_KEY) === "1"; } catch { stopped = false; }
  }
  return stopped || calm();
};

export function setStill(on) {
  stopped = on;
  try { localStorage.setItem(STILL_KEY, on ? "1" : ""); } catch { /* 存储受限时仅本次生效 */ }
}

/** 系统要求减少动态时不提供播放开关：默认静帧，点卡片播放钮才动。 */
export const stillButton = () => (calm() ? "" : `<button type="button" class="lk-link lk-still" data-a="still" aria-pressed="${isStill()}">${isStill() ? "让画面动起来" : "停住画面"}</button>`);

/** 根据容器实测宽度计算默认列数（1920 含侧栏 ~1652→5、1440 ~1172→4、1280 ~1012→3、平板→3、手机→2）。 */
export function autoCols(width = window.innerWidth) {
  if (width >= 1500) return 5;
  if (width >= 1080) return 4;
  if (width >= 720) return 3;
  return 2;
}

/** 读取用户持久化的桌面列数偏好（null 表示随视口自动）。 */
export function getSavedCols() {
  try {
    const raw = localStorage.getItem(COLS_KEY);
    if (!raw || raw === "auto") return null;
    const n = Number(raw);
    return Number.isInteger(n) && n >= 3 && n <= 8 ? n : null;
  } catch {
    return null;
  }
}

/** 持久化桌面密度列数偏好（传 null 恢复自动）。 */
export function setSavedCols(n) {
  try {
    if (n == null) localStorage.removeItem(COLS_KEY);
    else localStorage.setItem(COLS_KEY, String(Math.min(8, Math.max(3, Math.round(n)))));
  } catch { /* 存储受限忽略 */ }
}

/** 计算当前视口下实际生效列数。 */
export function effectiveCols(width = window.innerWidth, saved = getSavedCols()) {
  if (width < 640) return 2;
  if (width < 1024) return saved ? Math.min(3, Math.max(2, saved)) : autoCols(width);
  return saved ? Math.min(8, Math.max(3, saved)) : autoCols(width);
}

/** 将宽高比收敛在优雅画廊区间，防止极端细长图拉崩瀑布流。 */
export function clampAspect(ar) {
  const n = Number(ar);
  if (!Number.isFinite(n) || n <= 0) return 1.5;
  return Math.round(Math.min(2.6, Math.max(0.55, n)) * 1000) / 1000;
}

function parseAspectString(str) {
  if (typeof str !== "string") return 0;
  const m = /^(\d+(?:\.\d+)?)\s*[:/xX×]\s*(\d+(?:\.\d+)?)$/.exec(str.trim());
  if (!m) return 0;
  const w = Number(m[1]), h = Number(m[2]);
  return w > 0 && h > 0 ? w / h : 0;
}

/** 解析资产真实画幅比（优先 mediaMeta，平滑回退 cover / sample / 实测缓存）。 */
export function resolveAspectRatio(item, data = null) {
  if (!item || typeof item !== "object") return 1.5;
  if (item.id && ratioCache.has(item.id)) return ratioCache.get(item.id);

  const meta = item.mediaMeta;
  if (meta) {
    if (Number(meta.aspectRatio) > 0) return clampAspect(meta.aspectRatio);
    const parsed = parseAspectString(meta.aspectRatio);
    if (parsed > 0) return clampAspect(parsed);
    if (Number(meta.width) > 0 && Number(meta.height) > 0) return clampAspect(meta.width / meta.height);
  }
  const c = item.cover;
  if (c) {
    if (Number(c.width) > 0 && Number(c.height) > 0) return clampAspect(c.width / c.height);
    if (c.type === "audio") return 1.65;
  }
  const sample = item.id && data?.samples?.[item.id];
  if (sample) {
    const first = Array.isArray(sample.aspects) ? sample.aspects[0] : sample.aspect;
    const parsed = parseAspectString(first);
    if (parsed > 0) return clampAspect(parsed);
    if (Number(sample.width) > 0 && Number(sample.height) > 0) return clampAspect(sample.width / sample.height);
  }
  if (!c && !sample && !data?.sketches?.[item.id]) return 1.2;
  return 1.5;
}

export function rememberAspectRatio(id, ar) {
  if (id && Number(ar) > 0) ratioCache.set(id, clampAspect(ar));
}

/** 将 hex 颜色归入简单色相/明度桶，用于默认浏览态防同色扎堆。 */
function colorBucket(hex) {
  if (typeof hex !== "string") return "";
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return "";
  const n = parseInt(m[1], 16);
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  if (d < 0.12) return l < 0.28 ? "dark" : l > 0.78 ? "light" : "gray";
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return `h${Math.floor(h * 6)}`;
}

/** 提取标题/题材指纹，减少同模板题材（如连续“小车站”“咖啡馆”）扎堆相邻。 */
function stemOf(item) {
  const raw = String(item?.name || item?.subject || "");
  const m = /(小车站|咖啡馆|街角|雨夜|书店|灯塔|海边|山顶|森林|窗台|地铁|便利店)/.exec(raw);
  if (m) return m[1];
  return raw.replace(/[\s·—\-（(].*$/, "").slice(0, 3);
}

/** 默认浏览态防同质化打散（不用于搜索、严格排序或“我的”历史记录）。 */
export function diversifyItems(rows, data = null) {
  if (!Array.isArray(rows) || rows.length <= 4) return rows;
  const tierRank = { S: 0, A: 1, B: 2, C: 3 };
  // 先按质量层级做轻分组，同层内打散，绝不把已隔离 C 级顶到最前
  const sorted = [...rows].sort((a, b) => {
    const qa = a?.quarantined ? 4 : (tierRank[a?.qualityTier] ?? 1);
    const qb = b?.quarantined ? 4 : (tierRank[b?.qualityTier] ?? 1);
    return qa - qb;
  });
  const pool = sorted.map((item) => {
    const ar = resolveAspectRatio(item, data);
    return {
      item,
      sub: item?.sub || item?.lib || "",
      color: colorBucket(item?.dominantColors?.[0]),
      stem: stemOf(item),
      orient: ar < 0.9 ? "p" : ar > 1.25 ? "l" : "s",
      tier: item?.quarantined ? 4 : (tierRank[item?.qualityTier] ?? 1),
    };
  });
  const out = [];
  const windowSize = 4;
  while (pool.length) {
    const recent = out.slice(-windowSize);
    const baseTier = pool[0].tier;
    // 在同质量层级且前 24 项候选中挑选碰撞惩罚最低的作品
    let bestIdx = 0;
    let bestScore = Infinity;
    const scanLimit = Math.min(pool.length, 24);
    for (let i = 0; i < scanLimit; i++) {
      const cand = pool[i];
      if (cand.tier > baseTier && i > 0) break;
      let penalty = i * 0.08;
      for (let j = 0; j < recent.length; j++) {
        const prev = recent[recent.length - 1 - j];
        const w = j === 0 ? 3 : j === 1 ? 2 : 1;
        if (cand.sub && cand.sub === prev.sub) penalty += 2.2 * w;
        if (cand.color && cand.color === prev.color) penalty += 1.6 * w;
        if (cand.stem && cand.stem === prev.stem) penalty += 2.8 * w;
        if (j === 0 && cand.orient === prev.orient && recent.length >= 2 && recent[recent.length - 2].orient === cand.orient) {
          penalty += 1.4;
        }
      }
      if (penalty < bestScore) {
        bestScore = penalty;
        bestIdx = i;
        if (bestScore <= 0.1) break;
      }
    }
    out.push(pool.splice(bestIdx, 1)[0]);
  }
  return out.map((x) => x.item);
}

/** 可见区域内优先播放鼠标悬停项与最靠近视口中心的作品，并发上限 MAX_LIVE。 */
function autoPlay(host) {
  const seen = new Set(), live = new Map();
  let hot = null, raf = 0;
  const off = (pic) => {
    const x = live.get(pic);
    if (!x) return;
    live.delete(pic);
    x.pause(); x.removeAttribute("src"); x.load(); x.remove();
    delete pic.dataset.on;
  };
  const on = (pic) => {
    const x = Object.assign(document.createElement("video"), { muted: true, loop: true, playsInline: true, src: pic.dataset.src });
    x.setAttribute("aria-hidden", "true");
    x.tabIndex = -1;
    x.addEventListener("playing", () => { pic.dataset.on = ""; }, { once: true });
    live.set(pic, x);
    pic.append(x);
    x.play().catch(() => {});
  };
  const mid = (pic) => {
    const r = pic.getBoundingClientRect();
    return Math.abs(r.top + r.height / 2 - innerHeight / 2) + Math.abs(r.left + r.width / 2 - innerWidth / 2) * 0.2;
  };
  const pick = () => {
    raf = 0;
    const want = document.hidden ? [] : [...seen].filter((p) => p.isConnected).sort((a, b) => (b === hot) - (a === hot) || mid(a) - mid(b)).slice(0, MAX_LIVE);
    [...live.keys()].filter((p) => !want.includes(p)).forEach(off);
    want.filter((p) => !live.has(p)).forEach(on);
  };
  const soon = () => { raf ||= requestAnimationFrame(pick); };
  const eye = new IntersectionObserver((rows) => {
    rows.forEach((r) => (r.intersectionRatio >= 0.55 ? seen.add(r.target) : seen.delete(r.target)));
    soon();
  }, { threshold: [0, 0.55] });
  const watch = (root) => root.querySelectorAll(".lk-pic[data-src]").forEach((p) => { if (!p.dataset.watched) { p.dataset.watched = "1"; eye.observe(p); } });
  const over = (e) => { const p = e.target.closest?.(".lk-pic[data-src]"); if (p && p !== hot) { hot = p; soon(); } };
  watch(host);
  host.addEventListener("pointerover", over);
  document.addEventListener("visibilitychange", soon);
  return {
    watch,
    stop() {
      cancelAnimationFrame(raf);
      eye.disconnect();
      [...live.keys()].forEach(off);
      seen.clear();
      host.removeEventListener("pointerover", over);
      document.removeEventListener("visibilitychange", soon);
    },
  };
}

/** 启动一块画廊区域的视频预览播放策略（停住模式改为悬停播放）。 */
export function wallPlay(host) {
  if (!isStill()) return autoPlay(host);
  return { watch() {}, stop: hoverPlay(host) };
}

/** 保留旧导出签名兼容调用方。 */
export function spans(n) {
  return Array.from({ length: n }, () => 4);
}

/**
 * 渲染真实比例最短列平衡瀑布流墙。
 * 兼容旧签名 drawWall(host, rows, card, memory, opts)。
 * - card(item, span, idx) 需返回包含 `.lk-card` 的 HTML 字符串（可携带 style="--ar:..."）
 * - opts: { cols?: number | null, data?: object, captionHeight?: number, getAspect?: (item) => number }
 */
export function drawWall(host, rows, card, memory = {}, opts = {}) {
  const wrap = document.createElement("div");
  wrap.className = "lk-masonry lk-wall";
  const more = document.createElement("div");
  more.className = "lk-more-wall";
  more.innerHTML = `<button type="button" class="btn">再看</button>`;

  const cards = []; // 保留全部已渲染节点与估高权重，列数变化时无损重排
  const colEls = [];
  const colHeights = [];
  let at = 0;
  let currentCols = 0;
  let play = null;
  let eye = null;
  let resizeRaf = 0;
  let active = true;

  const estWeight = (item, el) => {
    const arAttr = Number(el?.dataset?.ar || 0);
    const ar = arAttr > 0 ? arAttr : (typeof opts.getAspect === "function" ? opts.getAspect(item) : resolveAspectRatio(item, opts.data));
    // 归一化估高：1 / ar + 底部标题预留相对权重
    const capW = opts.captionHeight ?? 0.22;
    return (1 / clampAspect(ar)) + capW;
  };

  const shortestCol = () => {
    let idx = 0;
    for (let i = 1; i < colHeights.length; i++) {
      if (colHeights[i] < colHeights[idx]) idx = i;
    }
    return idx;
  };

  const ensureColumns = (cols) => {
    if (cols === currentCols && colEls.length === cols) return false;
    currentCols = cols;
    wrap.style.setProperty("--cols", String(cols));
    wrap.dataset.cols = String(cols);
    colEls.length = 0;
    colHeights.length = 0;
    const frag = document.createDocumentFragment();
    for (let c = 0; c < cols; c++) {
      const col = document.createElement("div");
      col.className = "lk-masonry-col";
      col.setAttribute("role", "list");
      frag.append(col);
      colEls.push(col);
      colHeights.push(0);
    }
    wrap.replaceChildren(frag);
    // 将已创建卡片节点无损重排到新的最短列，绝不重新下载图片或销毁状态
    for (const entry of cards) {
      const target = shortestCol();
      colEls[target].append(entry.el);
      colHeights[target] += estWeight(entry.item, entry.el);
    }
    // 切换列数或缩放窗口后，将已加载项补齐至当前列数整数倍，消除末行 1 张孤卡
    if (at > 0 && at < rows.length && at % cols !== 0) {
      add(at + (cols - (at % cols)));
    }
    if (typeof opts.onColsChange === "function") opts.onColsChange(cols);
    return true;
  };

  const bindNaturalRatio = (entry) => {
    const img = entry.el.querySelector(".lk-pic img");
    if (!img) return;
    const sync = () => {
      if (!active || !img.naturalWidth || !img.naturalHeight) return;
      const realAr = clampAspect(img.naturalWidth / img.naturalHeight);
      const id = entry.item?.id || entry.el.dataset.id || "";
      if (id) rememberAspectRatio(id, realAr);
      const prev = Number(entry.el.dataset.ar || 0);
      if (Math.abs(realAr - prev) > 0.06) {
        entry.el.dataset.ar = String(realAr);
        const pic = entry.el.querySelector(".lk-pic");
        if (pic) pic.style.setProperty("--ar", String(realAr));
      }
    };
    if (img.complete && img.naturalWidth) sync();
    else img.addEventListener("load", sync, { once: true });
  };

  const add = (to) => {
    const end = Math.min(to, rows.length);
    if (end <= at) {
      more.hidden = at >= rows.length;
      return;
    }
    for (let i = at; i < end; i++) {
      const item = rows[i];
      const tpl = document.createElement("template");
      tpl.innerHTML = card(item, 4, i).trim();
      const el = tpl.content.firstElementChild;
      if (!el) continue;
      // 将 li 转为语义化的 listitem 容器（避免 ul 强依赖，兼容 flex 列）
      el.setAttribute("role", "listitem");
      const ar = typeof opts.getAspect === "function" ? opts.getAspect(item) : resolveAspectRatio(item, opts.data);
      const pic = el.querySelector(".lk-pic");
      if (pic && !pic.style.getPropertyValue("--ar")) {
        pic.style.setProperty("--ar", String(ar));
      }
      el.dataset.ar = String(ar);
      const entry = { item, el };
      cards.push(entry);
      const target = shortestCol();
      colEls[target].append(el);
      colHeights[target] += estWeight(item, el);
      bindNaturalRatio(entry);
    }
    at = end;
    memory.shown = at;
    play?.watch(wrap);
    more.hidden = at >= rows.length;
    more.firstChild.textContent = `加载更多（剩余 ${rows.length - at}）`;
  };

  const computeCols = () => {
    const hostWidth = host.clientWidth || window.innerWidth;
    const saved = opts.cols !== undefined ? opts.cols : getSavedCols();
    if (hostWidth < 640) return 2;
    if (hostWidth < 1024) return saved ? Math.min(3, Math.max(2, saved)) : (hostWidth >= 768 ? 3 : 2);
    return saved ? Math.min(8, Math.max(3, saved)) : autoCols(hostWidth);
  };

  ensureColumns(computeCols());
  host.append(wrap, more);

  more.firstChild.onclick = (e) => {
    e.stopPropagation();
    const prevCount = cards.length;
    add(at + stepFor(currentCols));
    cards[prevCount]?.el?.querySelector("button")?.focus({ preventScroll: true });
  };

  const initStep = stepFor(currentCols);
  add(Math.max(initStep, Math.min(memory.shown || 0, rows.length)));
  play = wallPlay(host);
  eye = new IntersectionObserver(([r]) => {
    if (r.isIntersecting && at < rows.length) add(at + stepFor(currentCols));
  }, { rootMargin: "800px" });
  eye.observe(more);

  const onResize = () => {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      if (!active || !host.isConnected) return;
      ensureColumns(computeCols());
    });
  };
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
  ro?.observe(host);
  window.addEventListener("resize", onResize);

  const stopFn = () => {
    active = false;
    cancelAnimationFrame(resizeRaf);
    eye.disconnect();
    ro?.disconnect();
    window.removeEventListener("resize", onResize);
    play?.stop();
  };
  // 挂载实时切换列数与读取当前实效列数方法，确保顶栏密度标签与实际 --cols 100% 一致
  stopFn.setCols = (nextCols) => {
    opts.cols = nextCols;
    if (!active) return;
    ensureColumns(computeCols());
  };
  stopFn.getCols = () => currentCols;
  return stopFn;
}
