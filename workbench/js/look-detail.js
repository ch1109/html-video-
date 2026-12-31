/** 详情页：首屏看效果、复制、应用；往下只放人要看的几句。制作细节留在规格里，供提示词和搜索使用，不在页面铺开。 */
import { looks, esc } from "./look-api.js";
import { lookStage, transport } from "./look-stage.js";
import { getMix, patchMix, toggleBorrow } from "./look-mix.js";
import { copy, openApply } from "./look-apply.js";
import { paramPanel, testValue } from "./look-params.js";
import { promptDesk } from "./look-prompts.js";
import { api } from "./api.js";
import { clock, coverOf, mediaStage } from "./look-media.js";
import { webPreview } from "./look-web.js";
import { detailViewV2 } from "./look-detail-v2.js";

const V2_MODE_KEY = "avs.look.detail.mode";
const readV2Mode = () => { try { return localStorage.getItem(V2_MODE_KEY) || ""; } catch { return ""; } };
const writeV2Mode = (m) => { try { m ? localStorage.setItem(V2_MODE_KEY, m) : localStorage.removeItem(V2_MODE_KEY); } catch {} };

const KIND = { style: "风格", effect: "动效", tech: "技术", craft: "手法" };
const ASPECT = { "16:9": "横屏", "9:16": "竖屏", "1:1": "方形" };
const TOKEN = /\{([tcxp]):([^{}]*)\}/g;
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const num = (x) => String(Math.round(x * 100) / 100);
const save = (name, text, type) => { const u = URL.createObjectURL(new Blob([text], { type })), a = document.createElement("a"); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); };

/** 技术示例怎么来的，如实写在画面下面 */
const BASIS = { real: "由这项技术真实运行后录制", asset: "运行官方示例素材后录制", simulated: "模拟画面，不是这项技术的真实输出", pending: "还没有视频，先看提示词" };
const demoNote = (x) => [BASIS[x.loop ? x.basis : "pending"], x.loop && x.note.replace(/。$/, ""), x.package && `所用工具：${x.package}`, x.license && `授权：${x.license}`].filter(Boolean).join("。") + "。";
const film = (src, poster, label) => `<video class="lk-sketch" muted loop playsinline controls${still() ? "" : " autoplay"} aria-label="${esc(label)}" poster="${poster || ""}" src="${src}"></video>`;

export async function detailView(v, id, opts = {}) {
  const modePref = readV2Mode();
  // 全库 653 条默认启用新版「S056 方案 A 详情模板」，仅当用户显式点「切回旧版详情」时回退旧版
  const useV2 = opts.force === "v2" || (opts.force !== "legacy" && modePref !== "legacy");
  if (useV2) {
    return detailViewV2(v, id, { fallbackLegacy: () => detailView(v, id, { force: "legacy" }) });
  }
  const { body, data, env, ctx } = v;
  const d = await looks.get(id), a = d.asset, spec = a.spec || {}, own = Boolean(d.sample), playable = d.sample || d.live;
  if (!body.isConnected || (v.isCurrent && !v.isCurrent())) return;
  // 有真实示例时先看示例；样片本身就能播，所以样片优先。另一种用按钮切过去
  const flip = v.memory.flip === id, asFiles = d.files.length > 0 && (playable && (own !== flip) ? false : true), live = asFiles ? null : playable;
  const media = asFiles ? mediaStage(d.files, a.name) : null;
  if (!body.isConnected || (v.isCurrent && !v.isCurrent())) return;
  looks.act("seen", { id }).then((u) => { data.user = u; }, () => {});
  const shown = live?.from || id, borrowed = live && !own && shown !== id, native = live?.duration || d.facts?.seconds || 5;
  const st = { params: {}, changed: {}, duration: null, aspect: live?.aspects[0] || "16:9" };
  const sec = () => st.duration || native, scale = () => sec() / native, facts = d.facts || {};
  const name = (i) => v.names[i]?.name || i;

  /** 规格文字 → 页面。时间能点，颜色带色块，文案随参数变化。 */
  const rich = (s) => esc(s).replace(TOKEN, (m) => {
    const [, k, raw] = m.match(/\{([tcxp]):([^{}]*)\}/);
    if (k === "t") return live ? `<button type="button" class="lk-t" data-t="${raw.split("-")[0]}" data-raw="${raw}"></button>` : `${raw.replace("-", "–")} 秒`;
    return `<span class="lk-v" data-k="${k}" data-raw="${raw}"></span>`;
  });
  const paramOf = (k, raw) => live?.params.find((p) => k === "p" ? p.key === raw : p.type === (k === "c" ? "color" : "text") && String(p.default).toLowerCase() === raw.toLowerCase());
  function fill() { // 参数变了，页面里引用到的数值一起变
    body.querySelectorAll(".lk-t[data-raw]").forEach((b) => { b.textContent = `${b.dataset.raw.split("-").map((x) => num(x * scale())).join("–")} 秒`; b.title = "跳到这一刻"; });
    body.querySelectorAll(".lk-v").forEach((n) => {
      const { k, raw } = n.dataset, el = document.createElement("textarea"); el.innerHTML = raw;
      const p = paramOf(k, el.value), x = p ? st.params[p.key] ?? p.default : el.value, text = p?.type === "choice" ? p.options[x] : String(x).startsWith("data:") ? "你的图片" : String(x).replace(/\n/g, "、");
      n.textContent = text; n.classList.toggle("lk-sw", /^#[0-9a-f]{3,6}$/i.test(text)); n.style.setProperty("--c", text);
    });
    body.querySelectorAll("[data-span]").forEach((n) => { const [x, y] = n.dataset.span.split("-"); n.textContent = `${num(x * sec())}–${num(y * sec())} 秒`; n.parentElement.title = n.textContent; });
  }
  const list = (rows, cls = "") => `<ul class="${cls}">${rows.map((x) => `<li>${rich(x)}</li>`).join("")}</ul>`;
  const block = (title, rows, cls) => rows?.length ? `<div><h3>${title}</h3>${list(rows, cls)}</div>` : "";
  // ---------- 首屏
  const tr = spec.traits || {}, words = [...new Set([tr.dir && tr.dir !== "none" && d.traitNames.dir[tr.dir], tr.space && d.traitNames.space[tr.space], tr.tone && d.traitNames.tone[tr.tone], ...(d.facets?.moods || []), ...(a.tags || [])].filter(Boolean))].slice(0, 7);
  const origin = d.media === "borrowed" ? `借用「${name(shown)}」的画面` : d.mediaNames[d.media];
  const demo0 = d.demos.find((q) => q.loop) || d.demos[0];
  const stageHtml = media ? media.html : live ? `<div class="lk-stagebox"><div class="lk-stagewrap"><div class="lk-stage"></div><button type="button" class="lk-mini-back" data-a="top" hidden>回到预览</button></div><div class="lk-stage lk-orig" hidden></div></div>
      <div class="lk-transport"></div>${spec.phases ? `<ol class="lk-track" aria-label="阶段，点击跳转">${spec.phases.map((p, i) => `<li style="--w:${p.to - p.from};--x:${p.from}"><button type="button" data-ph="${i}"><span data-span="${p.from}-${p.to}"></span></button></li>`).join("")}</ol>` : ""}
      <div class="lk-stage-opts">${live.aspects.length > 1 ? `<div class="lk-tabs" role="group" aria-label="画幅">${live.aspects.map((x, i) => `<button type="button" data-aspect="${x}" aria-pressed="${!i}">${ASPECT[x]}</button>`).join("")}</div>` : ""}
        ${own && live.params.some((p) => p.role) ? `<label>测试内容 <select data-test><option value="">样片原文案</option>${data.tests.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join("")}</select></label>` : ""}
        <button type="button" class="lk-link" data-a="orig" aria-pressed="false" hidden>和原版对比</button><p class="lk-fine lk-testnote">${esc(own ? d.sample.note : "")}</p></div>`
    : d.hasCode ? `<div class="lk-code"></div>`
    : demo0 ? `<div class="lk-stage lk-demo-stage">${demo0.loop ? film(demo0.loop, demo0.poster, `${a.name}：${demo0.name}`) : `<div class="lk-blank"><p>${esc(demo0.text)}</p><small>这条还没有视频</small></div>`}</div><p class="lk-fine lk-demo-note">${esc(demoNote(demo0))}</p>`
    : `<div class="lk-stage"><div class="lk-blank"><p>${esc(a.visual || a.action || a.role || a.summary)}</p><small>还没有示例画面，目前只有文字</small></div></div>`;
  const limits = !live || own ? "" : [borrowed ? (spec.shows ? `画面取自「${name(shown)}」。${spec.shows.replace(/[。；，]?$/, "。")}` : `画面取自「${name(shown)}」，里面不只有这一个动作。`) : "", "这是源码实时运行的示意，可以改文字、颜色和时长；只有横屏，换画幅需要重做排版。", live.sharp ? "" : "这一条放大后会走样，所以按原清晰度显示。", d.sketch?.simplified ? "这是简化画面，不是真实渲染或实拍。" : ""].filter(Boolean).join("");
  const fav = data.user.favorites.includes(id), fit = spec.fit || {}, ready = d.prompts.zh.length > 0;
  const use1 = spec.cases?.[0] ? `${spec.cases[0].title}：${spec.cases[0].scene}` : a.use || fit.types || "";

  // ---------- 各章节
  const sections = [];
  const add = (key, title, html) => { if (html && html.trim()) sections.push([key, title, html]); };
  const read = spec.plain ? `<p class="lk-lede">${rich(spec.plain)}</p>${block("别这样做", spec.mistakes?.slice(0, 3), "no")}`
    : a.kind === "tech" ? "" : `<p class="lk-empty">还没有拆解，目前只有一句话：${esc(a.visual || a.action || a.summary)}。可以点“修改”自己补，也可以请 Agent 拆解后由你确认。</p>`;
  const five = ready || live ? `<div class="lk-five">${live ? `<button type="button" class="btn btn-sm" data-a="export">导出 MP4</button><button type="button" class="btn btn-sm" data-a="clone">下载网页</button><button type="button" class="btn btn-sm" data-a="cloneTo">把源码放进作品</button>` : ""}${ready ? `<button type="button" class="btn btn-sm" data-a="task" title="附上提示词和当前设置。建好后对 Agent 说“做下一个任务”">建任务单给 Agent</button>` : ""}</div><p class="lk-out" role="status"></p>` : "";
  // 应用场景与变体：同一种卡片，上排是拿来做什么，下排是还能变成什么
  const cards = (title, rows) => rows.length ? `<div><h3 class="lk-sub-h">${title}</h3><ul class="lk-cards">${rows.join("")}</ul></div>` : "";
  const scenes = `${cards("可以用在", (spec.cases || []).slice(0, 3).map((c) => `<li><h4>${esc(c.title)}</h4><p>${rich(c.scene)}</p></li>`))}
      ${cards("还能变成", (spec.variants || []).slice(0, 3).map((x, i) => `<li><h4>${esc(x.name)}</h4><p>${rich(x.change)}</p><button type="button" class="lk-link" data-variant="${i}" aria-label="看提示词：${esc(x.name)}">看提示词</button></li>`))}
      ${block("不适合", spec.unfit?.slice(0, 3), "no")}
      ${live ? `<div class="lk-mine" hidden><h3>我存的版本</h3><div class="lk-mine-list"></div></div>` : ""}
      ${a.kind === "tech" || !spec.plain ? "" : `<details class="lk-more"><summary>我的内容适合用它吗？</summary><form class="lk-suit"><label class="sr-only" for="lk-suit">你的主题或脚本</label><textarea id="lk-suit" rows="3" maxlength="4000" placeholder="写一句主题，或贴上脚本"></textarea><div><button class="btn">看看适不适合</button><span class="lk-fine">按本机规则比对，不是大模型判断</span></div><div class="lk-suit-out" aria-live="polite"></div></form></details>`}`;
  const dims = spec.dims ? `<div class="lk-dims">${Object.entries(spec.dims).map(([k, x]) => `<article><h3 id="lk-dim-${k}">${data.dims[k]}</h3><p>${rich(x)}</p><button type="button" class="lk-link" data-dim="${k}" aria-describedby="lk-dim-${k}" aria-pressed="${getMix().borrow[k] === id}">${getMix().borrow[k] === id ? "已加入组合" : "只借这一项"}</button></article>`).join("")}</div>` : "";
  const t = spec.tech || {};
  const techMain = a.kind === "tech" && spec.plain ? `<p class="lk-lede">${rich(spec.plain)}</p><div class="lk-cols2">${block("什么时候用它", t.when?.slice(0, 3), "yes")}${block("什么时候别用", t.whenNot?.slice(0, 3), "no")}</div>` : "";
  const techUse = a.kind === "tech" ? `${t.pitfalls?.length ? `<dl class="lk-pits">${t.pitfalls.slice(0, 3).map((p) => `<div><dt>${esc(p.wrong)}</dt><dd>${esc(p.fix)}</dd></div>`).join("")}</dl>` : ""}${t.params?.length ? `<details class="lk-more"><summary>常用参数<small>${t.params.length} 个</small></summary><div class="lk-scroll"><table class="lk-table"><thead><tr><th>参数</th><th>常用值</th><th>改了会怎样</th></tr></thead><tbody>${t.params.map((p) => `<tr><td><code>${esc(p.name)}</code></td><td>${esc(p.value || "")}</td><td>${rich(p.effect)}</td></tr>`).join("")}</tbody></table></div></details>` : ""}` : "";
  const demos = d.demos.length ? `<ol class="lk-demos">${d.demos.map((x) => `<li><button type="button" class="lk-demo" data-demo="${x.id}" aria-pressed="${x === demo0}">${x.poster ? `<img src="${x.poster}" alt="" width="320" height="180" loading="lazy">` : `<span class="lk-nopic">待做</span>`}<b>${esc(x.name)}</b><small>${esc(x.text)}</small></button><p><button type="button" class="lk-link" data-prompt="${x.id}" aria-label="复制提示词：${esc(x.name)}">复制提示词</button><button type="button" class="lk-link" data-code="${x.id}" aria-label="看源码：${esc(x.name)}">看源码</button></p></li>`).join("")}</ol><div class="lk-demo-code" hidden></div>` : "";
  const prompt = `<div class="lk-deskbox"></div>${five}`;
  if (a.kind === "tech") { add("demos", "五条示例", demos); add("read", "是什么", techMain); add("use", "常见错误与参数", techUse); add("prompt", "提示词", prompt); add("scene", spec.variants?.length ? "应用场景与变体" : "应用场景", scenes); }
  else if (a.kind === "craft") {
    const names = data.taxonomy.libs.find((x) => x.code === d.place.lib)?.detail || {};
    const how = Object.entries(spec.detail || {}).map(([k, x]) => `<div><dt>${esc(names[k] || k)}</dt><dd>${rich(x)}</dd></div>`).join("");
    if (spec.segments?.length) add("parts", "分段拆解", `<ol class="lk-parts">${spec.segments.map((g) => `<li><button type="button" class="lk-t" data-seg="${g.from}">${clock(g.from) || "0 秒"} – ${clock(g.to)}</button><div><b>${esc(g.title)}</b><p>${esc(g.note)}</p>${g.refs.length ? `<p>${g.refs.map((i) => `<button type="button" class="lk-link" data-open="${i}">${esc(name(i))}</button>`).join("　")}</p>` : ""}</div></li>`).join("")}</ol>`);
    add("read", "怎么看懂它", read); add("how", "具体怎么做", how && `<dl class="lk-how">${how}</dl>`); add("prompt", "提示词", prompt); add("scene", "应用场景", scenes); add("dims", "只借一部分", dims);
  }
  else { add("read", "效果解析", read); add("prompt", "提示词", prompt); add("scene", "应用场景与变体", scenes); add("dims", a.kind === "effect" ? "运动拆解" : "视觉与运动", dims); }

  if (d.cited.length) add("cited", "在作品里怎么用", `<ul class="lk-parts">${d.cited.map((g) => `<li><button type="button" class="lk-t" data-open="${g.id}" data-at="${g.from}">${clock(g.from) || "0 秒"} – ${clock(g.to)}</button><div><b>${esc(g.name)}</b><p>${esc(g.title)}：${esc(g.note)}</p></div></li>`).join("")}</ul>`);
  const lib = data.taxonomy.libs.find((x) => x.code === d.place.lib), order = v.memory.order, at = order.indexOf(id);
  const where = a.kind === "tech" ? "技术索引" : lib ? `${lib.name}${d.place.sub ? `，${d.place.sub}` : ""}` : "待整理";

  body.innerHTML = `<article class="lk-page">
    <div class="lk-crumb"><button type="button" class="lk-back" data-a="back">← 返回</button>${at >= 0 && order.length > 1 ? `<span><button type="button" class="lk-back" data-step="-1"${at ? "" : " disabled"}>上一条</button><button type="button" class="lk-back" data-step="1"${at < order.length - 1 ? "" : " disabled"}>下一条</button></span>` : ""}<button type="button" class="lk-back lk-crumb-v2 u-ml-auto" data-a="use-v2">切到新版详情（方案 A）</button></div>
    <header class="lk-hero"><div class="lk-hero-stage">${stageHtml}${asFiles && spec.why ? `<p class="lk-why"><b>为什么用它</b>${esc(spec.why)}</p>` : ""}${d.files.length && playable ? `<button type="button" class="lk-link" data-a="flip">${asFiles ? (own ? "看完整样片" : d.media === "borrowed" ? "看配套画面" : "看动态示意") : "看示例图和视频"}</button>` : ""}${limits ? `<p class="lk-fine">${esc(limits)}</p>` : ""}${d.bindings.map((b) => `<p class="lk-fine">旧集锦里有一张同类试样「${esc(b.name)}」，关联待你确认。<button type="button" class="lk-link" data-a="plate" data-ref="${esc(b.ref)}">去看</button></p>`).join("")}</div>
      <div class="lk-intro">
        <div class="lk-side-about">
          <p class="lk-id"><span class="mono">${id}</span> ${a.kind === "tech" || !lib ? esc(where) : `<button type="button" class="lk-link" data-lib="${lib.code}">${esc(where)}</button>`}${d.place.also.length ? `<small>也用于 ${d.place.also.map((x) => esc(data.taxonomy.libs.find((y) => y.code === x)?.name)).join("、")}</small>` : ""}</p><h1 tabindex="-1">${esc(a.name)}</h1>
          <p class="lk-line">${rich(spec.oneLine || a.visual || a.action || a.role || a.summary)}</p>
          ${spec.core?.length ? `<ul class="lk-core" aria-label="识别特征">${spec.core.slice(0, 3).map((x) => `<li>${rich(x)}</li>`).join("")}</ul>` : ""}
          ${words.length ? `<ul class="lk-words" aria-label="关键词">${words.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
          <dl class="lk-facts">${use1 ? `<div><dt>典型用法</dt><dd>${esc(use1)}</dd></div>` : ""}${a.entries?.length ? `<div><dt>对应做法</dt><dd>${a.entries.slice(0, 3).map((x) => `<button type="button" class="lk-link" data-entry="${x.id}">${esc(x.name)}</button>${x.role === "near" ? "（相近）" : ""}`).join("、")}</dd></div>` : ""}<div><dt>画面来源</dt><dd>${esc(asFiles ? [...new Set(d.files.map((f) => f.sourceName))].join("、") : origin)}</dd></div>${a.kind === "tech" || a.kind === "craft" ? "" : `<div><dt>复刻测试</dt><dd>${esc(replicaLine(d))}</dd></div>`}</dl>
        </div>
        <div class="lk-side-tune" id="lk-tune" hidden><div class="lk-tune-head"><h2>自定义</h2><button type="button" class="lk-link" data-a="tune">收起</button></div><div class="lk-tune"></div><div class="lk-tune-foot"><button type="button" class="btn btn-sm" data-a="reset">恢复默认</button><button type="button" class="btn btn-sm" data-a="keep">存为我的版本</button></div></div>
        <div class="lk-acts">
          <button type="button" class="btn btn-primary btn-lg" data-a="copy"${ready ? "" : " disabled"}>${a.kind === "tech" ? "复制提示词" : "复制通用提示词"}</button>
          ${a.kind === "tech" || a.kind === "craft" && !spec.dims ? "" : `<button type="button" class="btn btn-lg" data-a="use">${env.onChoose ? "选它" : "应用到作品"}</button>`}
        </div>
        <div class="lk-acts lk-acts2">${d.prompts.zh.includes("replica") ? `<button type="button" class="btn btn-ghost" data-a="copyrep">复制复刻提示词</button>` : ""}${live ? `<button type="button" class="btn btn-ghost" data-a="tune" aria-expanded="false" aria-controls="lk-tune">自定义</button>` : ""}${spec.dims ? `<button type="button" class="btn btn-ghost" data-a="borrow">局部借鉴</button>` : ""}${a.kind === "tech" || a.kind === "craft" && !spec.dims ? "" : `<button type="button" class="btn btn-ghost" data-a="mix">加入组合</button>`}<button type="button" class="btn btn-ghost" data-a="fav" aria-pressed="${fav}">${fav ? "已收藏" : "收藏"}</button><button type="button" class="btn btn-ghost" data-a="cmp">${own ? "比较" : "加入对比"}</button><button type="button" class="btn btn-ghost" data-a="edit">修改</button></div>
      </div></header>
    <nav class="lk-nav" aria-label="本页内容">${sections.map(([k, n]) => `<button type="button" data-go="${k}">${n}</button>`).join("")}<button type="button" class="lk-nav-copy" data-a="copy"${ready ? "" : " disabled"}>复制提示词</button></nav>
    ${sections.map(([k, n, html]) => `<section class="lk-sec" id="lk-${k}" aria-labelledby="lk-h-${k}"><h2 id="lk-h-${k}" tabindex="-1">${n}</h2><div class="lk-sec-body">${html}</div></section>`).join("")}</article>`;
  // 换页后焦点落在标题上：读屏先报名字，再按几下 Tab 就到“复制”
  if (!document.activeElement || document.activeElement === document.body) body.querySelector("h1").focus({ preventScroll: true });

  // ---------- 运行
  const $ = (s) => body.querySelector(s), offs = [];
  if (d.hasCode && $(".lk-code")) { const c = coverOf(data, v.names[id] || a), w = webPreview($(".lk-code"), { run: `/looks/code/${id}.html`, gpu: d.codeFacts.gpu, outside: d.codeFacts.outside, video: c.type === "video" ? c.src : "", image: c.poster, name: a.name }); offs.push(w.destroy); }
  const clean = () => offs.splice(0).forEach((f) => f());
  v.cleanups.push(clean);
  const setup = () => ({ params: st.changed, ...(st.duration ? { duration: st.duration } : {}), ...(st.aspect !== "16:9" ? { aspect: st.aspect } : {}) });
  const desk = $(".lk-deskbox") ? promptDesk($(".lk-deskbox"), v, d, setup) : null;
  let stage, orig, bar, panel;
  const films = media?.bind(body, ctx, copy); if (films) offs.push(films.stop);
  if (films && v.memory.at !== undefined) { const x = v.memory.at; delete v.memory.at; films.seek(x); }
  const marks = () => [...new Set([...(spec.phases || []).map((p) => p.from * sec()), ...(facts.peaks || []).map((x) => x * scale())].map((x) => Math.round(x * 100) / 100))].sort((x, y) => x - y);
  const jump = (x, scroll = true) => { bar?.set(false); bar?.go(x); if (scroll && !$(".lk-stagewrap")?.classList.contains("mini") && innerWidth < 760) $(".lk-stage").scrollIntoView({ block: "center" }); };
  function onTime(t, total) {
    const x = t / total;
    (spec.phases || []).forEach((p, i) => { const on = x >= p.from && x < p.to || i === spec.phases.length - 1 && x >= p.to; body.querySelectorAll(`[data-ph="${i}"]`).forEach((b) => b.toggleAttribute("data-on", on)); });
  }
  function compare(on) {
    const box = $(".lk-orig"), b = $("[data-a=orig]");
    orig?.destroy(); orig = null; box.hidden = !on; box.parentElement.classList.toggle("two", on); b.setAttribute("aria-pressed", on); b.textContent = on ? "关闭对比" : "和原版对比";
    if (on) orig = lookStage(box, { id: shown, title: `${a.name} 原版`, aspect: st.aspect, params: {}, duration: st.duration, onReady: () => bar.refresh() });
  }
  if (live) {
    const opts = { id: shown, title: a.name, aspect: st.aspect, params: {} };
    stage = lookStage($(".lk-stage"), { ...opts, onReady: (i) => bar?.setDuration(i.duration) });
    bar = transport($(".lk-transport"), { duration: native, targets: () => [stage, orig].filter(Boolean), fullscreen: () => stage.frame, audioUrl: live.audio, extra: true, marks, onTime });
    offs.push(() => { bar.stop(); stage.destroy(); orig?.destroy(); });
    panel = paramPanel($(".lk-tune"), live, {
      onError: (m) => ctx.toast(m, true),
      onChange(all, changed, dur) {
        const timed = dur !== st.duration;
        Object.assign(st, { params: all, changed, duration: dur });
        stage.update({ params: changed, duration: dur }, 300); if (orig && timed) orig.update({ duration: dur }, 300);
        const any = Object.keys(changed).length > 0 || dur;
        $("[data-a=orig]").hidden = !any; if (!any && orig) compare(false);
        fill(); desk?.refresh();
      },
    });
    const test = $("[data-test]");
    if (test) test.onchange = () => {
      const x = data.tests.find((q) => q.id === test.value), next = {};
      live.params.forEach((p) => { const y = testValue(p, x); if (y !== null) next[p.key] = y; });
      if (x?.text.quote) for (const k of ["before", "after"]) if (live.params.some((p) => p.key === k)) next[k] = x.text[k] || "";
      $(".lk-testnote").textContent = [x?.note, d.sample.note].filter(Boolean).join(" ");
      panel.set(next, st.duration);
    };
    // 滚过首屏后预览缩成角落小窗；只改定位，不搬动 iframe，所以不会重新加载
    const wrap = $(".lk-stagewrap"), box = $(".lk-stagebox"), back = $(".lk-mini-back");
    const io = new IntersectionObserver(([e]) => {
      const on = !e.isIntersecting && e.boundingClientRect.top < 0 && !document.fullscreenElement;
      if (on) box.style.minHeight = `${wrap.offsetHeight}px`;
      wrap.classList.toggle("mini", on); back.hidden = !on; if (!on) box.style.minHeight = "";
    }, { threshold: 0.05 });
    io.observe(box); offs.push(() => io.disconnect());
    mine(d.variants);
  }
  function mine(rows) {
    const box = $(".lk-mine-list");
    if (!box) return;
    $(".lk-mine").hidden = !rows.length;
    box.innerHTML = `<ul>${rows.map((r) => `<li><button type="button" class="lk-link" data-mine="${r.id}">${esc(r.name)}</button><small>${esc(r.updatedAt.slice(0, 10))}${r.asset !== `${id}@${a.revision}` ? "，存于较早的版本" : ""}</small><button type="button" class="lk-link" data-drop="${r.id}" aria-label="删除 ${esc(r.name)}">删除</button></li>`).join("")}</ul>`;
    d.variants = rows;
  }
  // 当前读到哪一章
  const nav = $(".lk-nav"), seen = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) nav.querySelectorAll("[data-go]").forEach((b) => { const on = `lk-${b.dataset.go}` === e.target.id; on ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current"); if (on) nav.scrollTo({ left: b.offsetLeft - 60 }); }); }), { rootMargin: "-20% 0px -70% 0px" });
  body.querySelectorAll(".lk-sec").forEach((x) => seen.observe(x)); offs.push(() => seen.disconnect());
  const goTo = (k) => { const h = $(`#lk-h-${k}`); h?.scrollIntoView({ block: "start", behavior: still() ? "auto" : "smooth" }); h?.focus({ preventScroll: true }); };
  const tune = (on) => { $(".lk-side-tune").hidden = !on; $(".lk-side-about").hidden = on; $(".lk-acts2 [data-a=tune]").setAttribute("aria-expanded", on); if (on) $(".lk-tune :is(input,textarea,select)")?.focus({ preventScroll: true }); };
  const out = (html) => { $(".lk-out").innerHTML = html; };
  const small = () => Object.fromEntries(Object.entries({ ...st.changed, ...(st.duration ? { _duration: st.duration } : {}), ...(st.aspect !== "16:9" ? { _aspect: st.aspect } : {}) }).filter(([, x]) => !String(x).startsWith("data:")));
  const toMix = () => { if (a.kind === "style") patchMix({ style: id, params: small() }); else if (a.kind === "craft") patchMix({ borrow: { ...getMix().borrow, ...Object.fromEntries(Object.keys(spec.dims).map((k) => [k, id])) } }); else patchMix({ effect: id, params: small() }); };
  fill();

  $(".lk-suit")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const box = $(".lk-suit-out"), text = $("#lk-suit").value.trim();
    if (!text) return $("#lk-suit").focus();
    try {
      const r = await looks.act("suit", { id, text });
      box.innerHTML = `<p class="lk-verdict ${r.verdict}">${{ fit: "适合", maybe: "可以试，先看下面的提醒", poor: "不太适合" }[r.verdict]}</p>${r.ok.length || r.warn.length ? `<div class="lk-cols2">${block("对得上", r.ok, "yes")}${block("要留意", r.warn, "no")}</div>` : `<p class="lk-fine">没找到明显的对应或冲突，建议把下面的问题交给 Agent 判断。</p>`}
        ${r.spots.length ? `<h3>建议用在</h3><ul>${r.spots.map((x) => `<li>第 ${x.n} 句：${esc(x.text)}${x.strong ? "" : "（匹配较弱）"}</li>`).join("")}</ul>` : ""}${r.seconds ? `<p class="lk-fine">建议时长：${esc(r.seconds)}</p>` : ""}<button type="button" class="btn btn-sm" data-a="ask">复制问题，让 Agent 细看</button>`;
      box.dataset.ask = r.ask;
    } catch (x) { box.innerHTML = `<p class="lk-msg">${esc(x.message)}</p>`; }
  });

  body.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    const s = b.dataset, act = s.a;
    try {
      if (s.go) return goTo(s.go);
      if (s.entry) return env.go({ entry: s.entry });
      if (s.open) { if (s.at) v.memory.at = Number(s.at); return env.go({ id: s.open }); }
      if (s.seg) { films?.seek(Number(s.seg)); return $(".lk-hero").scrollIntoView({ block: "start", behavior: still() ? "auto" : "smooth" }); }
      if (s.step) return env.go({ id: order[at + Number(s.step)] });
      if (s.lib) { Object.assign(v.memory, { d: lib.domain, l: lib.code, g: "", s: "", v: "", k: "", f: ["", "", ""], marks: "", q: "", found: null, focus: "", scroll: 0 }); return env.go({}); }
      if (act === "flip") { v.memory.flip = flip ? "" : id; v.cleanups.splice(v.cleanups.indexOf(clean), 1); clean(); return detailView(v, id); }
      if (act === "copyrep") return await desk.copyMain("replica");
      if (s.t) return jump(Number(s.t) * scale());
      if (s.ph) return jump(spec.phases[s.ph].from * sec() + 0.001);
      if (s.aspect) { st.aspect = s.aspect; body.querySelectorAll("[data-aspect]").forEach((x) => x.setAttribute("aria-pressed", x === b)); stage.update({ aspect: s.aspect }); orig?.update({ aspect: s.aspect }); desk?.refresh(); return; }
      if (s.dim) {
        if (getMix().style === id) return ctx.toast("它已经是主风格，各项都会用到");
        toggleBorrow(s.dim, id); const on = getMix().borrow[s.dim] === id; b.setAttribute("aria-pressed", on); b.textContent = on ? "已加入组合" : "只借这一项"; return;
      }
      if (s.variant) { goTo("prompt"); return desk.pick("variant", { variant: Number(s.variant) }); }
      if (s.mine) { const r = d.variants.find((x) => x.id === s.mine); if (r.aspect !== st.aspect) $(`[data-aspect="${r.aspect}"]`)?.click(); panel.set(r.params, r.duration); st.open = r; $(".lk-stage").scrollIntoView({ block: "center" }); return ctx.toast(`已载入「${r.name}」`); }
      if (s.drop) { const r = d.variants.find((x) => x.id === s.drop); return ask(ctx, `删除「${r.name}」？`, "删除后不能恢复，原版不受影响。", "删除", async () => { await looks.act("dropvariant", { variantId: r.id }); mine(d.variants.filter((x) => x !== r)); }); }
      if (s.prompt) return copy(ctx, d.demos.find((x) => x.id === s.prompt).prompt, "已复制提示词");
      if (s.code) { const r = await looks.act("demo", { demo: s.code }), box = $(".lk-demo-code"); box.hidden = false; box.innerHTML = `<h3>${esc(d.demos.find((x) => x.id === s.code).name)}：源码</h3><button type="button" class="btn btn-sm">复制源码</button><pre class="lk-src"></pre>`; box.querySelector("pre").textContent = r.code; box.querySelector("button").onclick = (ev) => { ev.stopPropagation(); copy(ctx, r.code, "已复制源码"); }; return box.scrollIntoView({ block: "nearest" }); }
      if (s.demo) {
        const x = d.demos.find((q) => q.id === s.demo), host = $(".lk-demo-stage"), old = host.querySelector("video");
        if (old) { old.pause(); old.removeAttribute("src"); old.load(); }
        host.innerHTML = x.loop ? film(x.loop, x.poster, `${a.name}：${x.name}`) : `<div class="lk-blank"><p>${esc(x.text)}</p><small>这条还没有视频</small></div>`;
        $(".lk-demo-note").textContent = demoNote(x);
        body.querySelectorAll("[data-demo]").forEach((q) => q.setAttribute("aria-pressed", q === b));
        if (host.getBoundingClientRect().bottom < 120) host.scrollIntoView({ block: "center", behavior: still() ? "auto" : "smooth" });
        return;
      }
      if (act === "back") return env.go({});
      if (act === "use-v2") { writeV2Mode(""); v.cleanups.splice(v.cleanups.indexOf(clean), 1); clean(); return detailView(v, id, { force: "v2" }); }
      if (act === "top") return $(".lk-hero").scrollIntoView({ block: "start", behavior: still() ? "auto" : "smooth" });
      if (act === "copy") return await desk.copyMain();
      if (act === "tune") return tune($(".lk-side-tune").hidden);
      if (act === "reset") { panel.set({}); const x = $("[data-test]"); if (x) x.value = ""; return ctx.toast("已恢复默认"); }
      if (act === "orig") return compare(!orig);
      if (act === "keep") return keep();
      if (act === "use") { toMix(); return env.onChoose ? env.onChoose([a.name]) : await openApply(v); }
      if (act === "mix") { toMix(); return ctx.toast(`已把「${a.name}」加入组合`); }
      if (act === "borrow") { goTo("prompt"); return desk.pick("borrow"); }
      if (act === "fav") { const on = b.getAttribute("aria-pressed") !== "true"; data.user = await looks.act("favorite", { id, on }); b.setAttribute("aria-pressed", on); b.textContent = on ? "已收藏" : "收藏"; return; }
      if (act === "cmp" && !own) { const c = v.memory.compare; if (c.includes(id)) return ctx.toast("已经在对比里"); if (c.length > 2) return ctx.toast("最多同时对比三个"); v.memory.compare = [...c, id]; patchMix({}); return ctx.toast("已加入对比，再选一条就能并排看"); }
      if (act === "cmp") { const other = [...v.memory.compare.filter((x) => x !== id), ...Object.keys(data.samples).filter((x) => x[0] === id[0] && x !== id)].slice(0, 1); return env.go({ compare: [id, ...other].join(",") }); }
      if (act === "edit") return v.edit(a);
      if (act === "ask") return copy(ctx, $(".lk-suit-out").dataset.ask, "已复制，可以直接发给 Agent");
      if (act === "plate") { env.close?.(); return ctx.navigate("looks", null, true, { plates: s.ref }); }
      const make = { id, params: st.changed, aspect: st.aspect, ...(st.duration ? { duration: st.duration } : {}) };
      if (act === "clone") return await busy(b, "正在打包…", async () => { const r = await looks.act("clone", make); save(r.filename, r.html, "text/html"); out("已下载。直接打开就能循环播放；要逐帧导出，把它交给 Agent 或剪辑工具即可。"); });
      if (act === "cloneTo") return pickWork(ctx, env, "把模板放进哪部作品", async (pid) => { const r = await looks.project(pid, "clone", make); out(`已放进作品：<a href="${esc(r.url)}" target="_blank" rel="noopener">打开看看</a>。原库以后更新不会影响它。`); });
      if (act === "export") return await busy(b, "正在导出，约半分钟…", async () => { const r = await looks.act("export", make); out(`导出完成，${r.width}×${r.height}，${num(r.duration)} 秒：<a href="${esc(r.url)}" target="_blank" rel="noopener">打开</a>，<a href="${esc(r.url)}" download="${esc(a.name)}.mp4">下载</a>`); });
      if (act === "task") return await busy(b, "正在建单…", async () => { const kind = d.prompts.zh.includes("replica") ? "replica" : d.prompts.zh[0], r = await looks.act("prompt", { id, kind, ...setup(), params: small0() }); const x = await api.createTask({ title: `做一段「${a.name}」`, brief: `${r.text}\n\n参考资产：${id}`, aspect: st.aspect, targetSec: Math.round(sec()) }); const task = x.task || x; out(`已建任务单 ${esc(task.id)}。对 Agent 说“做下一个任务”，它就会接手。`); });
    } catch (err) { ctx.toast(err.message, true); }
  };
  const small0 = () => Object.fromEntries(Object.entries(st.changed).map(([k, x]) => [k, String(x).startsWith("data:") ? "1" : x]));
  function keep() {
    const cur = st.open;
    ctx.openModal("存为我的版本", `<form class="form-stack lk-form" id="lk-keepv"><label>名称<input class="input" name="name" required maxlength="40" value="${esc(cur?.name || "")}"></label><p class="lk-fine">记下当前的文字、颜色、图片、画幅和时长。原版不会被改动。</p><p class="lk-msg" role="alert"></p><div class="form-foot">${cur ? `<button type="button" class="btn" data-new>另存一份</button>` : ""}<button class="btn btn-primary">${cur ? "更新这一份" : "保存"}</button></div></form>`);
    const f = document.getElementById("lk-keepv"), go = async (vid) => { try { const r = await looks.act("variant", { id, name: f.elements.name.value, params: st.changed, aspect: st.aspect, ...(st.duration ? { duration: st.duration } : {}), ...(vid ? { variantId: vid } : {}) }); st.open = r; mine([...d.variants.filter((x) => x.id !== r.id), r]); ctx.closeModal(); ctx.toast("已保存，在“应用场景与变体”里可以再打开"); } catch (x) { f.querySelector(".lk-msg").textContent = x.message; } };
    f.onsubmit = (e) => { e.preventDefault(); go(cur?.id); };
    const n = f.querySelector("[data-new]"); if (n) n.onclick = () => go();
  }
  body.onkeydown = (e) => { if (bar && e.key === " " && !e.target.closest("input,textarea,select,button,summary,a")) { e.preventDefault(); bar.toggle(); } };
  if (v.memory.dims?.length && desk) { v.memory.dims = []; requestAnimationFrame(() => goTo("prompt")); }
}

const replicaLine = (d) => { const r = d.replica; return !r ? "还没测过" : !r.current ? "测过，之后提示词又改了" : r.pass ? "独立测试通过" : "测过，没有全部达标"; };

async function busy(b, text, fn) {
  const old = b.textContent;
  b.disabled = true; b.textContent = text;
  try { await fn(); } finally { b.disabled = false; b.textContent = old; }
}
function ask(ctx, title, text, yes, fn) {
  ctx.openModal(title, `<p>${esc(text)}</p><div class="form-foot"><button type="button" class="btn" data-no>取消</button><button type="button" class="btn btn-crimson" data-yes>${yes}</button></div>`);
  const box = document.querySelector("[data-yes]").closest(".form-foot");
  box.querySelector("[data-no]").onclick = () => ctx.closeModal();
  box.querySelector("[data-yes]").onclick = async () => { try { await fn(); ctx.closeModal(); } catch (x) { ctx.toast(x.message, true); } };
}
async function pickWork(ctx, env, title, fn) {
  if (env.pid) return fn(env.pid);
  const works = (await looks.projects()).filter((p) => !p.archived);
  if (!works.length) return ctx.toast("还没有作品，先建一部");
  ctx.openModal(title, `<form class="form-stack lk-form" id="lk-pick"><label>作品<select class="select" name="pid">${works.map((p) => `<option value="${esc(p.projectId)}">${esc(p.title || p.projectId)}</option>`).join("")}</select></label><p class="lk-msg" role="alert"></p><div class="form-foot"><button class="btn btn-primary">放进去</button></div></form>`);
  const f = document.getElementById("lk-pick");
  f.onsubmit = async (e) => { e.preventDefault(); try { await fn(f.elements.pid.value); ctx.closeModal(); } catch (x) { f.querySelector(".lk-msg").textContent = x.message; } };
}
