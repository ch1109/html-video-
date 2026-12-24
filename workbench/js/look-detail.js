/** 详情页：首屏看效果、复制、应用；往下按风格、动效、技术三种结构展开。内容全部来自资产规格和实测数据。 */
import { looks, esc } from "./look-api.js";
import { lookStage, transport } from "./look-stage.js";
import { getMix, patchMix, toggleBorrow } from "./look-mix.js";
import { copy, openApply } from "./look-apply.js";
import { paramPanel, testValue } from "./look-params.js";
import { promptDesk } from "./look-prompts.js";
import { api } from "./api.js";

const KIND = { style: "风格", effect: "动效", tech: "技术" };
const ASPECT = { "16:9": "横屏", "9:16": "竖屏", "1:1": "方形" };
const TOKEN = /\{([tcxp]):([^{}]*)\}/g;
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const num = (x) => String(Math.round(x * 100) / 100);
const save = (name, text, type) => { const u = URL.createObjectURL(new Blob([text], { type })), a = document.createElement("a"); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); };

/** 技术示例怎么来的，如实写在画面下面 */
const BASIS = { real: "由这项技术真实运行后录制", asset: "运行官方示例素材后录制", simulated: "模拟画面，不是这项技术的真实输出", pending: "还没有视频，先看提示词" };
const demoNote = (x) => [BASIS[x.loop ? x.basis : "pending"], x.loop && x.note.replace(/。$/, ""), x.package && `所用工具：${x.package}`, x.license && `授权：${x.license}`].filter(Boolean).join("。") + "。";
const film = (src, poster, label) => `<video class="lk-sketch" muted loop playsinline controls${still() ? "" : " autoplay"} aria-label="${esc(label)}" poster="${poster || ""}" src="${src}"></video>`;

export async function detailView(v, id) {
  const { body, data, env, ctx } = v;
  const d = await looks.get(id), a = d.asset, spec = a.spec || {}, live = d.sample || d.live, own = Boolean(d.sample);
  if (!body.isConnected) return;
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
    body.querySelectorAll(".lk-t").forEach((b) => { b.textContent = `${b.dataset.raw.split("-").map((x) => num(x * scale())).join("–")} 秒`; b.title = "跳到这一刻"; });
    body.querySelectorAll(".lk-v").forEach((n) => {
      const { k, raw } = n.dataset, el = document.createElement("textarea"); el.innerHTML = raw;
      const p = paramOf(k, el.value), x = p ? st.params[p.key] ?? p.default : el.value, text = p?.type === "choice" ? p.options[x] : String(x).startsWith("data:") ? "你的图片" : String(x).replace(/\n/g, "、");
      n.textContent = text; n.classList.toggle("lk-sw", /^#[0-9a-f]{3,6}$/i.test(text)); n.style.setProperty("--c", text);
    });
    body.querySelectorAll("[data-span]").forEach((n) => { const [x, y] = n.dataset.span.split("-"); n.textContent = `${num(x * sec())}–${num(y * sec())} 秒`; n.parentElement.title = n.textContent; });
  }
  const list = (rows, cls = "") => `<ul class="${cls}">${rows.map((x) => `<li>${rich(x)}</li>`).join("")}</ul>`;
  const block = (title, rows, cls) => rows?.length ? `<div><h3>${title}</h3>${list(rows, cls)}</div>` : "";
  const from = (k) => spec.claims?.[k] ? `<span class="lk-from">${esc(d.claimNames[spec.claims[k]])}</span>` : "";
  const thumbs = (rows, extra = () => "") => `<ul class="lk-thumbs">${rows.map((r) => `<li><button type="button" data-open="${r.id}">${r.poster ? `<img src="${r.poster}" alt="" loading="lazy" width="320" height="180">` : `<span class="lk-nopic">${esc(KIND[r.kind])}</span>`}<b>${esc(r.name)}</b>${extra(r) || `<small>${esc(r.line || "")}</small>`}</button></li>`).join("")}</ul>`;

  // ---------- 首屏
  const tr = spec.traits || {}, words = [...new Set([tr.dir && tr.dir !== "none" && d.traitNames.dir[tr.dir], tr.space && d.traitNames.space[tr.space], tr.tone && d.traitNames.tone[tr.tone], ...(d.facets?.moods || []), ...(a.tags || [])].filter(Boolean))].slice(0, 7);
  const media = d.media === "borrowed" ? `借用「${name(shown)}」的画面` : d.mediaNames[d.media];
  const demo0 = d.demos.find((q) => q.loop) || d.demos[0];
  const stageHtml = live ? `<div class="lk-stagebox"><div class="lk-stagewrap"><div class="lk-stage"></div><button type="button" class="lk-mini-back" data-a="top" hidden>回到预览</button></div><div class="lk-stage lk-orig" hidden></div></div>
      <div class="lk-transport"></div>${spec.phases ? `<ol class="lk-track" aria-label="阶段，点击跳转">${spec.phases.map((p, i) => `<li style="--w:${p.to - p.from};--x:${p.from}"><button type="button" data-ph="${i}"><span data-span="${p.from}-${p.to}"></span></button></li>`).join("")}</ol>` : ""}
      <div class="lk-stage-opts">${live.aspects.length > 1 ? `<div class="lk-tabs" role="group" aria-label="画幅">${live.aspects.map((x, i) => `<button type="button" data-aspect="${x}" aria-pressed="${!i}">${ASPECT[x]}</button>`).join("")}</div>` : ""}
        ${own && live.params.some((p) => p.role) ? `<label>测试内容 <select data-test><option value="">样片原文案</option>${data.tests.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join("")}</select></label>` : ""}
        <button type="button" class="lk-link" data-a="orig" aria-pressed="false" hidden>和原版对比</button><p class="lk-fine lk-testnote">${esc(own ? d.sample.note : "")}</p></div>`
    : d.hasCode ? `<div class="lk-stage lk-code"><div class="lk-blank"><p>这条收录了外部代码</p><small>会在隔离环境里运行：不能联网，也读不到工作台的内容。如果代码卡死，关掉这一页即可。</small><button type="button" class="btn" data-a="run">运行代码</button></div></div>`
    : demo0 ? `<div class="lk-stage lk-demo-stage">${demo0.loop ? film(demo0.loop, demo0.poster, `${a.name}：${demo0.name}`) : `<div class="lk-blank"><p>${esc(demo0.text)}</p><small>这条还没有视频</small></div>`}</div><p class="lk-fine lk-demo-note">${esc(demoNote(demo0))}</p>`
    : `<div class="lk-stage"><div class="lk-blank"><p>${esc(a.visual || a.action || a.role)}</p><small>还没有动态画面，这里只有文字资料</small></div></div>`;
  const limits = !live || own ? "" : [borrowed ? (spec.shows ? `画面取自「${name(shown)}」。${spec.shows.replace(/[。；，]?$/, "。")}` : `画面取自「${name(shown)}」，里面不只有这一个动作。`) : "", "这是源码实时运行的示意，可以改文字、颜色和时长；只有横屏，换画幅需要重做排版。", live.sharp ? "" : "这一条放大后会走样，所以按原清晰度显示。", d.sketch?.simplified ? "这是简化画面，不是真实渲染或实拍。" : ""].filter(Boolean).join("");
  const fav = data.user.favorites.includes(id), fit = spec.fit || {}, ready = d.prompts.zh.length > 0;
  const use1 = spec.cases?.[0] ? `${spec.cases[0].title}：${spec.cases[0].scene}` : a.use || fit.types || "";

  // ---------- 各章节
  const sections = [];
  const add = (key, title, html) => { if (html && html.trim()) sections.push([key, title, html]); };
  const effectOf = a.kind === "effect" ? `<dl class="lk-kv"><div><dt>动作</dt><dd>${esc(a.action)}</dd></div>${a.constraint ? `<div><dt>约束</dt><dd>${esc(a.constraint)}</dd></div>` : ""}</dl>` : "";
  const read = spec.plain ? `<p class="lk-lede">${rich(spec.plain)}</p>${effectOf}${spec.pro ? `<details class="lk-more"><summary>用专业术语描述</summary><p>${rich(spec.pro)}</p>${spec.terms?.length ? `<dl class="lk-terms">${spec.terms.map((t) => `<div><dt>${esc(t.zh)} <span lang="en">${esc(t.en)}</span></dt><dd>${esc(t.note || "")}</dd></div>`).join("")}</dl>` : ""}</details>` : ""}
      <div class="lk-cols3">${[["principle", a.kind === "tech" ? "原理" : "为什么成立"], ["attention", "视线怎么走"], ["mood", "带来什么感受"]].filter(([k]) => spec[k]).map(([k, n]) => `<div><h3>${n}${from(k)}</h3><p>${rich(spec[k])}</p></div>`).join("")}</div>
      <div class="lk-cols2">${block("少了就不成立", spec.core, "yes")}${block("常见做错的地方", spec.mistakes, "no")}</div>`
    : a.kind === "tech" ? "" : `<p class="lk-empty">还没有拆解，目前只有一句话：${esc(a.visual || a.action)}。可以点“修改”自己补，也可以请 Agent 拆解后由你确认。</p>${effectOf}`;
  const five = ready || live ? `<h3 class="lk-sub-h">除了复制，还可以</h3><ul class="lk-five">
      ${live ? `<li><div><b>拿走原始模板</b><p>同一份源码加上你现在的设置，离线能播，也能逐帧导出。要一模一样就用它。</p></div><span><button type="button" class="btn btn-sm" data-a="clone">下载网页</button><button type="button" class="btn btn-sm" data-a="cloneTo">放进作品</button></span></li>
      <li><div><b>导出成视频</b><p>按你现在的文字、图片、画幅和时长导出，和预览是同一份代码。</p></div><span><button type="button" class="btn btn-sm" data-a="export">导出 MP4</button></span></li>` : ""}
      ${ready ? `<li><div><b>交给 Agent 重新做</b><p>建一张任务单，附上复刻提示词和当前设置。工作台不会自己启动 Agent，你对它说“做下一个任务”就会开始。</p></div><span><button type="button" class="btn btn-sm" data-a="task">建任务单</button></span></li>` : ""}
      ${spec.dims ? `<li><div><b>只借一部分</b><p>勾选想要的维度，其他特征会写明不要带入。</p></div><span><button type="button" class="btn btn-sm" data-a="borrow">选择维度</button></span></li>` : ""}</ul><p class="lk-out" role="status"></p>` : "";
  const scenes = `${spec.cases?.length ? `<ol class="lk-cases">${spec.cases.map((c) => `<li><h3>${esc(c.title)}</h3><p><b>画面</b>${rich(c.scene)}</p><p><b>怎么动</b>${rich(c.motion)}</p>${c.use ? `<p><b>用在哪</b>${rich(c.use)}</p>` : ""}</li>`).join("")}</ol>` : ""}
      ${Object.keys(fit).length ? `<dl class="lk-kv">${[["types", "视频类型"], ["topics", "主题"], ["stage", "放在哪一段"], ["seconds", "时长"], ["density", "信息量"], ["assets", "要准备的素材"], ["pace", "节奏"]].filter(([k]) => fit[k]).map(([k, n]) => `<div><dt>${n}</dt><dd>${rich(fit[k])}</dd></div>`).join("")}</dl>` : ""}
      ${block("不适合", spec.unfit, "no")}
      ${a.kind === "tech" ? "" : `<form class="lk-suit"><label for="lk-suit">我的内容适合用它吗？</label><textarea id="lk-suit" rows="3" maxlength="4000" placeholder="写一句主题，或贴上脚本"></textarea><div><button class="btn">看看适不适合</button><span class="lk-fine">按本机规则比对，不是大模型判断</span></div><div class="lk-suit-out" aria-live="polite"></div></form>`}`;
  const phases = spec.phases ? `${curve(facts, spec.phases)}<ol class="lk-phases">${spec.phases.map((p, i) => `<li data-pi="${i}"><button type="button" class="lk-jump" data-ph="${i}" aria-label="跳到第 ${i + 1} 段"><span data-span="${p.from}-${p.to}"></span></button><div><b>${rich(p.action)}</b>${[["trigger", "由什么触发"], ["state", "画面状态"], ["how", "怎么做到"], ["purpose", "为什么这样"], ["sound", "声音"]].filter(([k]) => p[k]).map(([k, n]) => `<p><i>${n}</i><span>${rich(p[k])}</span></p>`).join("")}</div></li>`).join("")}</ol>` : "";
  const dims = spec.dims ? `<div class="lk-dims">${Object.entries(spec.dims).map(([k, x]) => { const n = spec.dimNotes?.[k] || {}; return `<article><h3 id="lk-dim-${k}">${data.dims[k]}${k === "sound" && !live?.audio ? '<span class="lk-from">创意建议，画面本身无声</span>' : ""}</h3><div><p>${rich(x)}</p>${[["why", "作用"], ["params", "参数"], ["needs", "前提"], ["clash", "容易冲突"]].filter(([q]) => n[q]).map(([q, t]) => `<p class="lk-sm"><i>${t}</i>${rich(n[q])}</p>`).join("")}</div><button type="button" class="lk-link" data-dim="${k}" aria-describedby="lk-dim-${k}" aria-pressed="${getMix().borrow[k] === id}">${getMix().borrow[k] === id ? "已加入组合" : "只借这一项"}</button></article>`; }).join("")}</div>
      ${facts.palette ? `<div class="lk-measure"><h3>画面里量到的颜色<span class="lk-from">程序测量，全片平均</span></h3><p>${facts.palette.slice(0, 6).map(([h, s]) => `<span class="lk-chipc" style="--c:${esc(h)}"><i></i>${esc(h)} <small>${Math.round(s * 100)}%</small></span>`).join("")}</p></div>` : ""}` : "";
  const vars = `${spec.variants?.length ? `<ol class="lk-vars">${spec.variants.map((x, i) => `<li><h3>${esc(x.name)}</h3><p><i>保留</i>${rich(x.keep)}</p><p><i>改变</i>${rich(x.change)}</p><p><i>适合</i>${rich(x.fit)}</p>${x.how ? `<p><i>做法</i>${rich(x.how)}</p>` : ""}<button type="button" class="lk-link" data-variant="${i}">看这个方向的提示词</button></li>`).join("")}</ol>` : ""}
      <div class="lk-block-row">${block("可以调整", spec.adaptable)}${block("可以自由发挥", spec.free)}</div>
      ${live ? `<div class="lk-mine"><h3>我存的版本</h3><div class="lk-mine-list"></div></div>` : ""}`;
  const t = spec.tech || {};
  const techMain = a.kind === "tech" && spec.plain ? `<p class="lk-lede">${rich(spec.plain || a.role)}</p>${t.principle ? `<h3>原理</h3><p>${rich(t.principle)}</p>` : ""}<div class="lk-cols2">${block("什么时候用它", t.when, "yes")}${block("什么时候别用", t.whenNot, "no")}</div>` : "";
  const techUse = a.kind === "tech" ? `${t.params?.length ? `<div class="lk-scroll"><table class="lk-table"><thead><tr><th>参数</th><th>常用值</th><th>改了会怎样</th></tr></thead><tbody>${t.params.map((p) => `<tr><td><code>${esc(p.name)}</code></td><td>${esc(p.value || "")}</td><td>${rich(p.effect)}</td></tr>`).join("")}</tbody></table></div>` : ""}${t.pitfalls?.length ? `<h3>常见错误</h3><dl class="lk-pits">${t.pitfalls.map((p) => `<div><dt>${esc(p.wrong)}</dt><dd>${esc(p.fix)}</dd></div>`).join("")}</dl>` : ""}${t.timing || t.export ? `<dl class="lk-kv">${t.timing ? `<div><dt>时间怎么控制</dt><dd>${esc(t.timing)}</dd></div>` : ""}${t.export ? `<div><dt>导出</dt><dd>${esc(t.export)}</dd></div>` : ""}</dl>` : ""}` : "";
  const demos = d.demos.length ? `<ol class="lk-demos">${d.demos.map((x) => `<li><button type="button" class="lk-demo" data-demo="${x.id}" aria-pressed="${x === demo0}">${x.poster ? `<img src="${x.poster}" alt="" width="320" height="180" loading="lazy">` : `<span class="lk-nopic">待做</span>`}<b>${esc(x.name)}</b><small>${esc(x.text)}</small></button><p><button type="button" class="lk-link" data-prompt="${x.id}" aria-label="复制提示词：${esc(x.name)}">复制提示词</button><button type="button" class="lk-link" data-code="${x.id}" aria-label="看源码：${esc(x.name)}">看源码</button></p></li>`).join("")}</ol><div class="lk-demo-code" hidden></div>` : "";
  const build = a.kind === "tech" ? "" : `${spec.build?.length ? `<h3>画面怎么搭起来（从后往前）</h3><ol class="lk-build">${spec.build.map((x) => `<li>${rich(x)}</li>`).join("")}</ol>` : ""}
      <div class="lk-cols2">${block("制作顺序和要点", spec.steps)}${block("做完逐条核对", spec.checks, "check")}</div>${block("做不到或不建议的", spec.limits)}
      ${live ? `<dl class="lk-kv"><div><dt>这份画面用的</dt><dd>${esc((live.vendor || live.tech || []).join("、") || "Canvas 2D")}，画面只由时间决定，可以逐帧导出</dd></div></dl>` : ""}
      ${d.related.tech.length ? `<h3>也可以用这些技术做</h3>${thumbs(d.related.tech)}` : ""}
      ${d.source ? `<details class="lk-more"><summary>看源码<small>${d.source.length > 9999 ? `${Math.round(d.source.length / 1000)} 千字` : `${d.source.length} 字`}，公用工具函数不在内</small></summary><p><button type="button" class="btn btn-sm" data-a="copysrc">复制源码</button></p><pre class="lk-src"></pre></details>` : ""}${proof(d)}`;
  const rel = `${d.related.pairs.length ? `<h3>可以这样搭配</h3>${thumbs(d.related.pairs, (r) => `<small>${esc(r.why)}</small>${r.order ? `<small><i>先后</i>${esc(r.order)}</small>` : ""}`)}` : ""}
      ${a.kind !== "tech" && d.related.effects.length ? `<h3>常配的动效</h3>${thumbs(d.related.effects)}` : ""}${d.related.usedByStyles.length ? `<h3>用到它的风格</h3>${thumbs(d.related.usedByStyles.slice(0, 8))}` : ""}${d.related.usedByEffects.length ? `<h3>用到它的动效</h3>${thumbs(d.related.usedByEffects.slice(0, 8))}` : ""}${d.related.example.length ? `<h3>放进完整画面里看</h3>${thumbs(d.related.example)}` : ""}
      ${d.related.similar.length ? `<h3>${a.kind === "tech" ? "作用相近的技术" : "看起来相近的"}</h3>${thumbs(d.related.similar, (r) => `${r.same ? `<small><i>像在</i>${esc(r.same)}</small>` : ""}${r.gap ? `<small><i>不同在</i>${esc(r.gap)}</small>` : ""}`)}` : ""}`;
  if (a.kind === "tech") {
    add("demos", "五条示例", demos); add("read", "是什么", techMain); add("use", "参数与常见错误", techUse); add("prompt", "提示词", `<div class="lk-deskbox"></div>${five}`); add("scene", "应用场景", scenes); add("rel", "相关推荐", rel);
  } else if (a.kind === "effect") {
    add("read", "效果解析", read); add("phase", "过程与触发", phases); add("prompt", "提示词", `<div class="lk-deskbox"></div>${five}`); add("dims", "运动拆解", dims); add("scene", "应用场景", scenes); add("vars", "创意变体", vars); add("build", "技术实现", build); add("rel", "相关推荐", rel);
  } else {
    add("read", "效果解析", read); add("prompt", "提示词", `<div class="lk-deskbox"></div>${five}`); add("scene", "应用场景", scenes); add("phase", "时间轴", phases); add("dims", "视觉与运动", dims); add("vars", "创意变体", vars); add("build", "技术实现", build); add("rel", "相关推荐", rel);
  }

  body.innerHTML = `<article class="lk-page">
    <button type="button" class="lk-back" data-a="back">← 返回</button>
    <header class="lk-hero"><div class="lk-hero-stage">${stageHtml}${limits ? `<p class="lk-fine">${esc(limits)}</p>` : ""}${d.bindings.map((b) => `<p class="lk-fine">旧集锦里有一张同类试样「${esc(b.name)}」，关联待你确认。<button type="button" class="lk-link" data-a="plate" data-ref="${esc(b.ref)}">去看</button></p>`).join("")}</div>
      <div class="lk-intro">
        <div class="lk-side-about">
          <p class="lk-id"><span class="mono">${id}</span> ${esc(a.category || KIND[a.kind])}</p><h1>${esc(a.name)}</h1>
          <p class="lk-line">${rich(spec.oneLine || a.visual || a.action || a.role)}</p>
          ${words.length ? `<ul class="lk-words" aria-label="关键词">${words.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
          <dl class="lk-facts">${use1 ? `<div><dt>典型用法</dt><dd>${esc(use1)}</dd></div>` : ""}<div><dt>画面来源</dt><dd>${esc(media)}</dd></div>${a.kind === "tech" ? "" : `<div><dt>复刻测试</dt><dd>${esc(replicaLine(d))}</dd></div>`}</dl>
        </div>
        <div class="lk-side-tune" id="lk-tune" hidden><div class="lk-tune-head"><h2>自定义</h2><button type="button" class="lk-link" data-a="tune">收起</button></div><div class="lk-tune"></div><div class="lk-tune-foot"><button type="button" class="btn btn-sm" data-a="reset">恢复默认</button><button type="button" class="btn btn-sm" data-a="keep">存为我的版本</button></div></div>
        <div class="lk-acts">
          <button type="button" class="btn btn-primary btn-lg" data-a="copy"${ready ? "" : " disabled"}>${a.kind === "tech" ? "复制提示词" : "复制复刻提示词"}</button>
          ${a.kind === "tech" ? "" : `<button type="button" class="btn btn-lg" data-a="use">${env.onChoose ? "选它" : "应用到作品"}</button>`}
        </div>
        <div class="lk-acts lk-acts2">${live ? `<button type="button" class="btn btn-ghost" data-a="tune" aria-expanded="false" aria-controls="lk-tune">自定义</button>` : ""}${spec.dims ? `<button type="button" class="btn btn-ghost" data-a="borrow">局部借鉴</button>` : ""}${a.kind === "tech" ? "" : `<button type="button" class="btn btn-ghost" data-a="mix">加入组合</button>`}<button type="button" class="btn btn-ghost" data-a="fav" aria-pressed="${fav}">${fav ? "已收藏" : "收藏"}</button>${own ? `<button type="button" class="btn btn-ghost" data-a="cmp">比较</button>` : ""}</div>
      </div></header>
    <nav class="lk-nav" aria-label="本页内容">${sections.map(([k, n]) => `<button type="button" data-go="${k}">${n}</button>`).join("")}<button type="button" class="lk-nav-copy" data-a="copy"${ready ? "" : " disabled"}>复制提示词</button></nav>
    ${sections.map(([k, n, html]) => `<section class="lk-sec" id="lk-${k}" aria-labelledby="lk-h-${k}"><h2 id="lk-h-${k}" tabindex="-1">${n}</h2><div class="lk-sec-body">${html}</div></section>`).join("")}
    <details class="lk-more lk-origin"><summary>版本、来源与完成情况</summary><ul class="lk-states">${Object.entries(d.stateNames).map(([k, n]) => `<li class="${d.states[k] ? "yes" : ""}">${n}<span class="sr-only">${d.states[k] ? "：是" : "：否"}</span></li>`).join("")}</ul>
      ${d.missing.length ? `<p class="lk-fine">还缺：${esc(d.missing.join("、"))}</p>` : ""}${a.kind !== "tech" && !d.prompts.en.length ? `<p class="lk-fine">英文内容待补。</p>` : ""}
      <p class="lk-fine">第 ${a.revision} 版。规格依据：${esc(data.basis[a.provenance?.spec?.basis] || "尚未拆解")}。来源：${esc(a.origin || "你收录的")}${a.license ? `；授权：${esc(a.license)}` : ""}</p>
      ${d.history.length ? `<ol class="lk-history">${d.history.slice().reverse().map((h) => `<li>第 ${h.revision} 版 · ${esc(h.at.slice(0, 16).replace("T", " "))} · ${esc(data.basis[h.basis] || "")} ${esc(h.note || "")}${h.revision !== a.revision ? ` <button type="button" class="lk-link" data-restore="${h.revision}">恢复这一版</button>` : ""}</li>`).join("")}${d.history[0].revision > 1 ? `<li>第 1 版 · 原库 <button type="button" class="lk-link" data-restore="1">恢复这一版</button></li>` : ""}</ol>` : ""}
      <button type="button" class="btn btn-sm" data-a="edit">修改这一条</button></details></article>`;

  // ---------- 运行
  const $ = (s) => body.querySelector(s), offs = [];
  v.cleanups.push(() => offs.splice(0).forEach((f) => f()));
  if (d.source && $(".lk-src")) $(".lk-src").textContent = d.source;
  const setup = () => ({ params: st.changed, ...(st.duration ? { duration: st.duration } : {}), ...(st.aspect !== "16:9" ? { aspect: st.aspect } : {}) });
  const desk = $(".lk-deskbox") ? promptDesk($(".lk-deskbox"), v, d, setup) : null;
  let stage, orig, bar, panel;
  const marks = () => [...new Set([...(spec.phases || []).map((p) => p.from * sec()), ...(facts.peaks || []).map((x) => x * scale())].map((x) => Math.round(x * 100) / 100))].sort((x, y) => x - y);
  const jump = (x, scroll = true) => { bar?.set(false); bar?.go(x); if (scroll && !$(".lk-stagewrap")?.classList.contains("mini") && innerWidth < 760) $(".lk-stage").scrollIntoView({ block: "center" }); };
  function onTime(t, total) {
    const x = t / total;
    (spec.phases || []).forEach((p, i) => { const on = x >= p.from && x < p.to || i === spec.phases.length - 1 && x >= p.to; body.querySelectorAll(`[data-ph="${i}"]`).forEach((b) => b.toggleAttribute("data-on", on)); });
    $(".lk-curve")?.style.setProperty("--p", x);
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
    box.innerHTML = rows.length ? `<ul>${rows.map((r) => `<li><button type="button" class="lk-link" data-mine="${r.id}">${esc(r.name)}</button><small>${esc(r.updatedAt.slice(0, 10))}，改了 ${Object.keys(r.params).length} 项${r.duration ? `，${r.duration} 秒` : ""}${r.asset !== `${id}@${a.revision}` ? "，存于较早的版本" : ""}</small><button type="button" class="lk-link" data-drop="${r.id}" aria-label="删除 ${esc(r.name)}">删除</button></li>`).join("")}</ul>` : `<p class="lk-fine">在“自定义”里改好后点“存为我的版本”，会出现在这里。原版不受影响。</p>`;
    d.variants = rows;
  }
  // 当前读到哪一章
  const nav = $(".lk-nav"), seen = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) nav.querySelectorAll("[data-go]").forEach((b) => { const on = `lk-${b.dataset.go}` === e.target.id; on ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current"); if (on) nav.scrollTo({ left: b.offsetLeft - 60 }); }); }), { rootMargin: "-20% 0px -70% 0px" });
  body.querySelectorAll(".lk-sec").forEach((x) => seen.observe(x)); offs.push(() => seen.disconnect());
  const goTo = (k) => { const h = $(`#lk-h-${k}`); h?.scrollIntoView({ block: "start", behavior: still() ? "auto" : "smooth" }); h?.focus({ preventScroll: true }); };
  const tune = (on) => { $(".lk-side-tune").hidden = !on; $(".lk-side-about").hidden = on; $(".lk-acts2 [data-a=tune]").setAttribute("aria-expanded", on); if (on) $(".lk-tune :is(input,textarea,select)")?.focus({ preventScroll: true }); };
  const out = (html) => { $(".lk-out").innerHTML = html; };
  const small = () => Object.fromEntries(Object.entries({ ...st.changed, ...(st.duration ? { _duration: st.duration } : {}), ...(st.aspect !== "16:9" ? { _aspect: st.aspect } : {}) }).filter(([, x]) => !String(x).startsWith("data:")));
  const toMix = () => { if (a.kind === "style") patchMix({ style: id, params: small() }); else patchMix({ effect: id, params: small() }); };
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
      if (s.open) return env.go({ id: s.open });
      if (s.go) return goTo(s.go);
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
      if (s.restore) { await looks.act("restore", { id, revision: Number(s.restore), baseRevision: a.revision }); ctx.toast("已恢复，成为新的一版"); return env.go({ id }); }
      if (act === "back") return env.go({});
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
      if (act === "cmp") { const other = [...v.memory.compare.filter((x) => x !== id), ...Object.keys(data.samples).filter((x) => x[0] === id[0] && x !== id)].slice(0, 1); return env.go({ compare: [id, ...other].join(",") }); }
      if (act === "edit") return v.edit(a);
      if (act === "ask") return copy(ctx, $(".lk-suit-out").dataset.ask, "已复制，可以直接发给 Agent");
      if (act === "copysrc") return copy(ctx, d.source, "已复制源码");
      if (act === "plate") { env.close?.(); return ctx.navigate("looks", null, true, { plates: s.ref }); }
      if (act === "run") { const f = document.createElement("iframe"); f.setAttribute("sandbox", "allow-scripts"); f.title = "外部代码"; f.src = `/looks/code/${id}.html`; $(".lk-code").replaceChildren(f); return offs.push(() => f.remove()); }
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
    const f = document.getElementById("lk-keepv"), go = async (vid) => { try { const r = await looks.act("variant", { id, name: f.elements.name.value, params: st.changed, aspect: st.aspect, ...(st.duration ? { duration: st.duration } : {}), ...(vid ? { variantId: vid } : {}) }); st.open = r; mine([...d.variants.filter((x) => x.id !== r.id), r]); ctx.closeModal(); ctx.toast("已保存，在“创意变体”里可以再打开"); } catch (x) { f.querySelector(".lk-msg").textContent = x.message; } };
    f.onsubmit = (e) => { e.preventDefault(); go(cur?.id); };
    const n = f.querySelector("[data-new]"); if (n) n.onclick = () => go();
  }
  body.onkeydown = (e) => { if (bar && e.key === " " && !e.target.closest("input,textarea,select,button,summary,a")) { e.preventDefault(); bar.toggle(); } };
  if (v.memory.dims?.length && desk) { v.memory.dims = []; requestAnimationFrame(() => goTo("prompt")); }
}

const replicaLine = (d) => { const r = d.replica; return !r ? "还没测过" : !r.current ? "测过，之后提示词又改了" : r.pass ? "独立测试通过，差距见“技术实现”" : "测过，没有全部达标"; };

/** 程序量到的逐帧变化曲线，和阶段画在同一条时间轴上 */
function curve(f, phases) {
  const m = f.motion;
  if (!m?.length) return "";
  const top = Math.max(...m) || 1, pts = m.map((y, i) => `${((i / (m.length - 1)) * 1000).toFixed(1)},${(78 - (y / top) * 70).toFixed(1)}`).join(" ");
  return `<figure class="lk-curve"><svg viewBox="0 0 1000 80" preserveAspectRatio="none" role="img" aria-label="画面变化量随时间的曲线">${phases.map((p, i) => i ? `<line x1="${p.from * 1000}" x2="${p.from * 1000}" y1="0" y2="80"/>` : "").join("")}<polygon points="0,80 ${pts} 1000,80"/></svg><i></i><figcaption>曲线越高，画面变化越大。由程序逐帧测量，只反映像素变化，不代表观感。</figcaption></figure>`;
}

/** 复刻测试与导出验证：只写真正跑过的结果 */
function proof(d) {
  const r = d.replica, ex = d.evidence.filter((x) => x.type === "export");
  const rows = r ? Object.entries(r.rows).map(([k, x]) => `<tr><td>${esc(r.names[k][0])}<small>${esc(r.names[k][1])}</small></td><td>${x.value}</td><td>${r.names[k][2] === "ge" ? "不低于" : "不高于"} ${x.limit}</td><td>${x.pass ? "达标" : "没达标"}</td></tr>`).join("") : "";
  return `<h3>复刻测试</h3>${r ? `<p>${r.current ? "" : "提示词在测试后改过，下面是旧提示词的结果，仅供参考。"}让一个没看过样片的 Agent 只凭提示词重做，再和原片逐项比对。第 ${r.round} 轮，${esc(r.at.slice(0, 10))}。</p><figure class="lk-replica"><img src="${esc(r.sheet)}" alt="上排是原片，下排是凭提示词重做的结果，同一时刻对照" loading="lazy"><figcaption>上排原片，下排重做，同一时刻对照</figcaption></figure><div class="lk-scroll"><table class="lk-table"><thead><tr><th>比什么</th><th>实测</th><th>要求</th><th>结果</th></tr></thead><tbody>${rows}</tbody></table></div><p class="lk-fine">达标只说明关键画面和节奏接近，不是逐像素相同。要完全一致，请用“拿走原始模板”。</p>` : `<p class="lk-fine">这一条还没有做过独立复刻测试，不能保证别的工具只凭提示词做得一样。要完全一致，请用“拿走原始模板”。</p>`}
    ${ex.length ? `<p class="lk-fine">真实导出核对过的画幅：${[...new Set(ex.map((x) => ASPECT[x.aspect] || x.aspect))].join("、")}。预览与导出画面一致。</p>` : ""}`;
}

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
