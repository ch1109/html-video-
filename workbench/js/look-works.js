/** 真实作品：列表和单件页。画面只用平台自己的播放器，点了才加载；不下载，也不存副本。 */
import { looks, esc } from "./look-api.js";
import { openLike } from "./look-like.js";

const SITE = { bilibili: "哔哩哔哩", youtube: "YouTube", vimeo: "Vimeo", tiktok: "TikTok", douyin: "抖音" };
export const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const by = (w) => [w.author || "作者未知", w.published || "", w.kindNames?.join("、") || ""].filter(Boolean).map(esc).join("，");

/** 一件作品的入口。没有画面可放（不存别人的截图），就把片名和看点写大。 */
export const workCard = (w) => `<li class="wk-card"><button type="button" data-work="${esc(w.id || w.work)}"><b>${esc(w.title)}</b><span>${esc(w.take || w.say || "")}</span><small>${by(w)}${w.clips ? `，${w.clips} 段可看` : ""}</small></button></li>`;

export async function drawWorks(host, v, kind = "") {
  let d;
  try { d = await looks.act("works", { kind }); } catch (e) { host.innerHTML = `<div class="lk-none"><p>没能打开：${esc(e.message)}</p><button type="button" class="btn" data-a="retry">重试</button></div>`; return () => {}; }
  if (!host.isConnected) return () => {};
  const ready = d.items.filter((w) => w.ready), rest = d.items.filter((w) => !w.ready);
  host.innerHTML = `<div class="lk-feel"><div role="group" aria-label="哪一类">${[["", "全部"], ...Object.entries(d.kinds)].map(([k, n]) => `<button type="button" data-kind="${k}" aria-pressed="${k === kind}">${n}</button>`).join("")}</div></div>
    ${ready.length ? `<ul class="wk-list">${ready.map(workCard).join("")}</ul>` : `<div class="lk-none"><p>还没有标好片段的作品。要看过画面、写明从第几秒看起，才会放在这里。</p></div>`}
    ${rest.length ? `<section class="lk-band wk-rest"><h2>只读过报道，还没人看过画面</h2><ul class="wk-list">${rest.map(workCard).join("")}</ul></section>` : ""}`;
  host.onclick = (e) => {
    const b = e.target.closest("[data-kind]");
    if (!b) return;
    e.stopPropagation();
    drawWorks(host, v, b.dataset.kind).then(() => host.querySelector(`[data-kind="${b.dataset.kind}"]`)?.focus());
  };
  return () => {};
}

/** 单件作品：左边播放器，右边是值得看的片段。点片段就从那一秒放。 */
export async function workView(v, id) {
  const { body, env } = v;
  let w;
  try { w = await looks.act("work", { id }); } catch (e) { body.innerHTML = `<header class="lk-top"><button type="button" class="lk-back" data-a="back">← 返回</button><h1>没有打开</h1></header><p class="lk-none">${esc(e.message)}</p>`; body.onclick = (x) => { if (x.target.dataset.a) env.go({ d: "front", l: "works" }); }; return; }
  if (!body.isConnected) return;
  const site = w.player && (SITE[w.player.site] || "原网站"), name = (i) => esc(w.names[i] || i);
  let now = w.clips[0] || null, on = false;
  const ref = (i) => (v.names[i] ? `<button type="button" class="lk-link" data-open="${i}">${name(i)}</button>` : `<button type="button" class="lk-link" data-entry="${i}">${name(i)}</button>`);
  body.innerHTML = `<article class="wk"><header class="lk-top"><button type="button" class="lk-back" data-a="back">← 返回</button><div><h1 tabindex="-1">${esc(w.title)}</h1><p class="lk-fine">${by(w)}</p></div></header>
    <div class="wk-main"><div class="wk-see"><div class="wk-screen"></div><p class="lk-fine wk-note"></p></div>
      <section class="wk-side"><h2>${w.clips.length ? "值得看的几段" : "还没有标出片段"}</h2>
        ${w.clips.length ? `<ol class="wk-clips">${w.clips.map((c) => `<li data-id="${c.id}"><button type="button" data-clip="${c.id}"><span class="wk-time">${mmss(c.from)}</span><b>${esc(c.title)}</b></button><div class="wk-more"><p>${esc(c.see)}</p><p><b>为什么好</b>${esc(c.why)}</p>${c.how ? `<p><b>怎么做</b>${esc(c.how)}</p>` : ""}${c.refs.length ? `<p><b>用到的做法</b>${c.refs.map(ref).join("、")}</p>` : ""}<button type="button" class="btn btn-primary" data-like="${c.id}">我喜欢这几秒</button></div></li>`).join("")}</ol>`
          : `<p>${w.seen === "page" ? "看过画面，还没标从第几秒看起。" : "目前只读过文字介绍，没人看过画面，所以不评好坏。"}</p>`}</section></div>
    <div class="wk-about">${w.say ? `<p>${esc(w.say)}</p>` : ""}${w.take ? `<p><b>可以借的一点</b>${esc(w.take)}</p>` : ""}${w.limits ? `<p class="lk-fine">${esc(w.limits)}</p>` : ""}
      ${w.topics.length ? `<p><b>收在这些专题里</b>${w.topics.map((t) => `<button type="button" class="lk-link" data-front="${t.id}">${esc(t.title)}</button>`).join("、")}</p>` : ""}
      <details class="fr-more"><summary>来源和热度</summary><ul class="fr-plain">${w.links.map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.platform)}<span class="sr-only">（新窗口打开）</span></a>${x.why ? ` <small>${esc(x.why)}</small>` : ""}</li>`).join("")}
        ${w.heat.map((h) => `<li>${esc(h.platform)}${esc(h.metric)} ${h.value === null ? "看不到" : `${h.value.toLocaleString("zh-CN")} ${esc(h.unit)}`} <small>${esc(h.at)}，${esc(h.basis)}</small></li>`).join("")}</ul>
        <p class="lk-fine">只能用来学习和参考，不能把画面、声音或素材放进作品。${w.checkedAt ? `${esc(w.checkedAt)} 核对过来源。` : ""}</p></details></div></article>`;
  const screen = body.querySelector(".wk-screen"), note = body.querySelector(".wk-note");
  /** 没点之前这里只有字，不向外站发任何请求。 */
  function cover() {
    on = false;
    note.textContent = "";
    screen.innerHTML = w.player ? `<button type="button" class="wk-go" data-a="play"><i aria-hidden="true"></i><strong>${now ? `从 ${mmss(now.from)} 开始放` : "在这里播放"}</strong><small>画面由${site}提供，点了才连接</small></button>` : `<div class="wk-go"><strong>这件作品没有能在页面里播放的片源</strong><small>打开下面的来源去看</small></div>`;
  }
  function play() {
    const p = now?.player || w.player, f = document.createElement("iframe");
    if (!p) return;
    on = true;
    Object.assign(f, { src: p.src, title: `${w.title}，${site}播放器`, allowFullscreen: true, referrerPolicy: "strict-origin-when-cross-origin" });
    f.allow = "autoplay; fullscreen; encrypted-media; picture-in-picture";
    screen.replaceChildren(f);
    note.innerHTML = `${now && !p.seek ? `${site}不能直接跳到指定时间，请拖到 ${mmss(now.from)}。` : now ? `正在看 ${mmss(now.from)} 到 ${mmss(now.to)}。` : ""}放不出来就<a href="${esc(w.watch)}" target="_blank" rel="noopener noreferrer">去${site}看</a>。`;
  }
  const mark = () => body.querySelectorAll(".wk-clips > li").forEach((x) => { const me = x.dataset.id === now?.id; x.toggleAttribute("data-on", me); x.querySelector("[data-clip]").setAttribute("aria-expanded", me); });
  v.cleanups.push(() => screen.replaceChildren());
  body.onclick = (e) => {
    const s = e.target.closest("button")?.dataset || {};
    if (s.a === "back") history.length > 1 ? history.back() : env.go({ d: "front", l: "works" });
    else if (s.a === "play") play();
    else if (s.clip) { now = w.clips.find((c) => c.id === s.clip); mark(); on ? play() : cover(); }
    else if (s.like) { const c = w.clips.find((x) => x.id === s.like); openLike(v, { ref: `${w.id}#${c.id}`, range: [c.from, c.to], name: `《${w.title}》${c.title}`, url: w.watch }); }
    else if (s.open) env.go({ id: s.open });
    else if (s.entry) env.go({ entry: s.entry });
    else if (s.front) env.go({ front: s.front });
  };
  cover(); mark();
  body.querySelector("h1").focus({ preventScroll: true });
}

