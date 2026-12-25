/** 看图选择：说不清喜欢什么的人，从几张同一题目的作品里点出喜欢哪一处。
 * 点选只在这次有效，点了「以后也这样」才记进我的审美；系统猜的只当建议，确认过的才会写进要求。 */
import { looks, esc } from "./look-api.js";
import { copy, openApply } from "./look-apply.js";
import { lookStage, transport } from "./look-stage.js";
import { addRules, dropRule, getMix, patchMix } from "./look-mix.js";
import { rememberDialog } from "./look-taste.js";
import { carry } from "./research.js";

const KEY = "avs.look.see.v1";
// anchor 目前最像的一张；picks 已选（每处一种）；nots 不要；only 只比哪一处；seen 看过的；past 上一步
const fresh = (medium = "image") => ({ medium, anchor: "", picks: {}, nots: {}, only: "", seen: [], show: [], words: "", past: [], asked: "" });
let state = fresh();
try { state = { ...fresh(), ...JSON.parse(sessionStorage.getItem(KEY)) }; } catch { /* 私密浏览时只留在内存 */ }
const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch { /* 同上 */ } };

const apart = (dims, a, b) => dims.filter((d) => a.traits[d.id] !== b.traits[d.id]);
const byId = (x, y) => (x.id < y.id ? -1 : 1);

/** 下一组看哪几张。纯计算：同样的选择每次给同样的结果。
 *  没选过：挑差别最大的；选了最像的一张：挑只差一处的；只比某一处：每种取值各一张，其余尽量一样。 */
export function nextRound(board, s) {
  const { dims, items } = board, seen = new Set(s.seen), anchor = items.find((i) => i.id === s.anchor);
  const banned = (i) => Object.entries(s.nots).some(([d, v]) => v.includes(i.traits[d]));
  if (s.only) {
    const d = dims.find((x) => x.id === s.only), rest = dims.filter((x) => x !== d), ok = items.filter((i) => !banned(i));
    const far = (i, base) => rest.filter((x) => (s.picks[x.id] ? i.traits[x.id] !== s.picks[x.id] : base && i.traits[x.id] !== base.traits[x.id])).length;
    // 先定一张做基准，再给每种取值找和它最接近的
    const groups = d.values.map((v) => ok.filter((i) => i.traits[d.id] === v.id)).filter((g) => g.length);
    const base = anchor || ok.map((i) => [i, groups.reduce((n, g) => n + Math.min(...g.map((x) => far(x, i))), 0) + far(i, null)]).sort(([x, m], [y, n]) => m - n || byId(x, y))[0]?.[0];
    const rows = groups.map((g) => g.map((i) => [i, far(i, base)]).sort(([x, m], [y, n]) => m - n || byId(x, y))[0]).sort((x, y) => x[1] - y[1]).slice(0, 3);
    return { ids: rows.map(([i]) => i.id), relaxed: false };
  }
  let pool = items.filter((i) => !seen.has(i.id) && !banned(i)), relaxed = false;
  // 全都符合的不够三张，就把差得最少的补上，并告诉用户
  const miss = (i) => Object.entries(s.picks).filter(([d, v]) => i.traits[d] !== v).length, good = pool.filter((i) => i !== anchor && !miss(i));
  if (good.length >= 3) pool = good; else if (Object.keys(s.picks).length) relaxed = pool.length > good.length;
  if (anchor) {
    const rows = pool.filter((i) => i !== anchor).map((i) => [i, apart(dims, i, anchor)]).sort(([x, a], [y, b]) => miss(x) - miss(y) || a.length - b.length || byId(x, y)), out = [], used = new Set();
    for (const [i, d] of rows) if (out.length < 3 && d.length === 1 && !used.has(d[0].id)) { out.push(i.id); used.add(d[0].id); }
    for (const [i] of rows) if (out.length < 3 && !out.includes(i.id)) out.push(i.id);
    return { ids: out, relaxed };
  }
  const out = [], past = items.filter((i) => seen.has(i.id)), lead = !past.length && board.first.filter((i) => pool.some((x) => x.id === i));
  if (lead?.length) out.push(...lead.slice(0, 3));
  while (out.length < 3 && out.length < pool.length) {
    const near = (i) => Math.min(9, ...[...past.slice(-6), ...out.map((o) => items.find((x) => x.id === o))].map((x) => apart(dims, i, x).length));
    out.push(pool.filter((i) => !out.includes(i.id)).sort((x, y) => miss(x) - miss(y) || near(y) - near(x) || byId(x, y))[0].id);
  }
  return { ids: out, relaxed };
}

export async function chooseView(v) {
  const { body, env, ctx } = v, data = await looks.act("see");
  if (!body.isConnected) return;
  if (!data.mediums?.[state.medium]) state = fresh(Object.keys(data.mediums || {})[0]);
  const board = () => data.mediums[state.medium], dimOf = (d) => board().dims.find((x) => x.id === d), valOf = (d, x) => dimOf(d).values.find((y) => y.id === x), ref = (d, x) => `SEE-${state.medium}-${d}-${x}`;
  let film = null, open = "", photo = "";
  const quiet = () => { film?.bar.stop(); film?.stages.forEach((s) => s.destroy()); film = null; };
  v.cleanups.push(quiet, () => { if (photo) URL.revokeObjectURL(photo); carry.photo = null; }); // 参考图只在这一页用，离开就放掉

  /** 每次选择前记下原样，撤回时整个还原。 */
  function step(patch, turn = true) {
    const { past, ...now } = state;
    state = { ...state, ...patch, past: [...past, now].slice(-30) };
    if (turn) { state.seen = [...new Set([...state.seen, ...now.show])]; const r = nextRound(board(), state); state.show = r.ids; state.relaxed = r.relaxed; open = ""; }
    save(); draw(turn);
  }
  const pick = (d, x, on = true) => { const picks = { ...state.picks }, nots = { ...state.nots, [d]: (state.nots[d] || []).filter((y) => y !== x) }; if (on) picks[d] = x; else delete picks[d]; return { picks, nots }; };
  const ban = (d, x) => { const picks = { ...state.picks }, now = state.nots[d] || []; if (picks[d] === x) delete picks[d]; return { picks, nots: { ...state.nots, [d]: now.includes(x) ? now.filter((y) => y !== x) : [...now, x] } }; };

  function caption(i, rows) {
    const a = board().items.find((x) => x.id === state.anchor), dims = board().dims;
    if (state.only) { const n = apart(dims.filter((d) => d.id !== state.only), i, rows[0]).length; return n && i !== rows[0] ? `另有 ${n} 处也不一样，别只归到${dimOf(state.only).name}上` : ""; }
    if (a) { const d = apart(dims, i, a); return `和你选的比，变了${d.length > 2 ? ` ${d.length} 处` : ""}：${d.map((x) => `${x.name}（${valOf(x.id, a.traits[x.id]).name} → ${valOf(x.id, i.traits[x.id]).name}）`).join("、")}`; }
    return dims.map((d) => [d, rows.filter((r) => r.traits[d.id] === i.traits[d.id]).length]).filter(([, n]) => n === 1).slice(0, 3).map(([d]) => valOf(d.id, i.traits[d.id]).name).join("、");
  }
  const parts = (i) => `<fieldset class="lk-parts"><legend>喜欢哪一处，或不要哪一处</legend>${board().dims.map((d) => { const x = i.traits[d.id], n = valOf(d.id, x).name; return `<div><span>${esc(d.name)}：${esc(n)}</span><button type="button" data-want="${d.id}:${x}" aria-pressed="${state.picks[d.id] === x}" aria-label="要${esc(n)}">要</button><button type="button" data-ban="${d.id}:${x}" aria-pressed="${Boolean(state.nots[d.id]?.includes(x))}" aria-label="不要${esc(n)}">不要</button></div>`; }).join("")}</fieldset>`;
  function draw(turn = true) {
    const b = board(), rows = state.show.map((i) => b.items.find((x) => x.id === i)).filter(Boolean), a = b.items.find((x) => x.id === state.anchor), d = state.only && dimOf(state.only);
    const hold = !turn && document.activeElement?.closest(".lk-see") && [...["want", "ban", "drop", "part", "a"].map((k) => [k, document.activeElement.dataset[k]])].find(([, x]) => x);
    if (turn) quiet();
    const top = d ? `只比${d.name}` : a ? "比这张多一点或少一点" : "先看这三个，哪个更像你想要的";
    const why = !rows.length ? "" : state.medium === "image" ? `画的都是同一个「${esc(b.subject)}」，只看画法。` : rows.every((i) => i.same) ? "用的是同一段示例文案，只看动法和版面。" : `${rows.filter((i) => !i.same).map((i) => `「${esc(i.name)}」`).join("")}里有自己的内容，和别的不完全一样，看动法就好。`;
    const picture = (i) => (state.medium === "image" ? `<button type="button" class="lk-see-pic" data-zoom="${i.id}" aria-label="放大看"><img src="${i.url}" alt="${esc(i.alt || i.name)}"></button>` : `<div class="lk-stage" data-s="${i.id}"></div>`);
    if (turn) body.innerHTML = `<div class="lk-see"><header class="lk-top"><button type="button" class="lk-back" data-a="back">← 返回</button><h1></h1><div class="lk-tabs" role="group" aria-label="看什么">${Object.entries(data.mediums).map(([k, x]) => `<button type="button" data-medium="${k}" aria-pressed="${k === state.medium}">${esc(x.name)}</button>`).join("")}</div></header>
      <div class="lk-see-base"></div><p class="lk-see-why" role="status"></p><div class="lk-see-row" style="--n:${Math.max(2, rows.length)}">${rows.map((i) => `<section data-id="${i.id}">${picture(i)}<div class="lk-see-text"></div></section>`).join("")}</div><div class="lk-transport"></div><div class="lk-see-acts"></div><section class="lk-want" aria-label="我想要的感觉"></section></div>`;
    const $ = (s) => body.querySelector(s);
    $("h1").textContent = rows.length ? top : "都看过了";
    $(".lk-see-why").innerHTML = rows.length ? `${why}${state.relaxed ? "完全符合的不够三个，后面的只符合一部分。" : ""}` : `${b.items.length} 个都看过了。已选的还在，可以从头再看一遍。`;
    $(".lk-see-base").innerHTML = a && !d ? `${a.url ? `<img src="${a.url}" alt="你选的：${esc(a.alt || a.name)}">` : ""}<span>你说更像的是这张${a.url ? "" : `：${esc(a.name)}`}。下面几张各变一点。</span>` : "";
    rows.forEach((i) => { $(`[data-id="${i.id}"] .lk-see-text`).innerHTML = `<p>${d ? `<b>${esc(valOf(d.id, i.traits[d.id]).name)}</b>${state.picks[d.id] === i.traits[d.id] ? " 已选" : ""}` : ""}<span>${esc(caption(i, rows))}</span></p><div>${d ? `<button type="button" class="btn" data-want="${d.id}:${i.traits[d.id]}" aria-pressed="${state.picks[d.id] === i.traits[d.id]}">要这样的</button><button type="button" class="btn btn-ghost" data-ban="${d.id}:${i.traits[d.id]}" aria-pressed="${Boolean(state.nots[d.id]?.includes(i.traits[d.id]))}">不要</button>` : `<button type="button" class="btn" data-like="${i.id}">更像这个</button><button type="button" class="btn btn-ghost" data-part="${i.id}" aria-expanded="${open === i.id}">只喜欢一部分</button>`}</div>${open === i.id ? parts(i) : ""}`; });
    $(".lk-see-acts").innerHTML = `${d ? `<button type="button" class="btn" data-a="done">继续看别的</button>` : rows.length ? `<button type="button" class="btn" data-a="none">都不对</button><button type="button" class="btn btn-ghost" data-a="more">换一组</button>` : `<button type="button" class="btn" data-a="again">从头再看</button>`}<button type="button" class="btn btn-ghost" data-a="undo"${state.past.length ? "" : " disabled"}>撤回上一步</button>${state.anchor || Object.keys(state.picks).length ? `<button type="button" class="btn btn-ghost" data-a="reset">全部重来</button>` : ""}`;
    want($(".lk-want"));
    if (turn && state.medium === "motion" && rows.length) {
      const stages = rows.map((i) => lookStage($(`[data-s="${i.id}"]`), { id: i.id, title: i.name, test: b.test, aspect: "16:9", duration: 8 }));
      film = { stages, bar: transport($(".lk-transport"), { duration: 8, targets: () => stages, fullscreen: () => $(".lk-see-row") }) };
    }
    if (hold) body.querySelector(`[data-${hold[0]}="${CSS.escape(hold[1])}"]`)?.focus({ preventScroll: true });
    else if (turn && state.past.length) $("h1").tabIndex = -1, $("h1").focus({ preventScroll: true });
  }
  /** 我想要的感觉：已选、不要、建议、还没定。建议不会自己变成要求。 */
  function want(el) {
    const a = board().items.find((x) => x.id === state.anchor), on = Object.entries(state.picks), no = Object.entries(state.nots).flatMap(([d, v]) => v.map((x) => [d, x]));
    const hint = a ? board().dims.filter((d) => !state.picks[d.id] && !state.nots[d.id]?.length).map((d) => [d.id, a.traits[d.id]]) : [], left = board().dims.filter((d) => !state.picks[d.id]);
    const chip = ([d, x], k) => `<span class="lk-chip${k === "ban" ? " is-no" : ""}">${k === "ban" ? "不要" : ""}${esc(dimOf(d).name)}：${esc(valOf(d, x).name)}<button type="button" data-drop="${k}:${d}:${x}" aria-label="去掉 ${esc(valOf(d, x).name)}">×</button></span>`;
    el.innerHTML = `<h2>我想要的感觉</h2><label class="lk-see-words">用自己的话说（可不填）<input class="input" name="words" maxlength="200" value="${esc(state.words)}" placeholder="例如：画面轻一点"></label>
      <dl><div><dt>已选</dt><dd>${on.map((x) => chip(x, "pick")).join("") || "<small>还没有。点图下面的按钮，或在“还没定”里挑一处来比</small>"}</dd></div>
      ${no.length ? `<div><dt>不要</dt><dd>${no.map((x) => chip(x, "ban")).join("")}</dd></div>` : ""}
      ${hint.length ? `<div><dt>建议</dt><dd>${hint.map(([d, x]) => `<button type="button" class="lk-hint" data-want="${d}:${x}" aria-pressed="false">${esc(dimOf(d).name)}：${esc(valOf(d, x).name)}</button>`).join("")}<small>来自你说更像的那张，点了才算数</small></dd></div>` : ""}
      ${left.length ? `<div><dt>还没定</dt><dd>${left.map((d) => `<button type="button" class="lk-link" data-only="${d.id}">${esc(d.name)}</button>`).join("")}<small>点一下，只比这一处</small></dd></div>` : ""}</dl>
      <div class="lk-acts"><button type="button" class="btn btn-primary" data-a="use"${on.length ? "" : " disabled"}>用到作品里</button><button type="button" class="btn" data-a="copy"${on.length || no.length || state.words ? "" : " disabled"}>复制这些要求</button>${on.length || no.length ? `<button type="button" class="btn btn-ghost" data-a="always">以后也这样</button>` : ""}${!on.length && no.length ? "<small>至少选一处想要的，才能用到作品里</small>" : ""}</div>
      <details class="lk-photo"${photo ? " open" : ""}><summary>我有一张参考图</summary>${photo ? `<img src="${photo}" alt="你放的参考图"><p>这里还不能以图搜图。可以对着它在“还没定”里逐处挑；想让 AI 分析这张图，就存进研究室。</p><div><button type="button" class="btn" data-a="keep">存进研究室</button><button type="button" class="btn btn-ghost" data-a="unphoto">拿掉</button></div>` : `<label class="btn">选一张图<input type="file" accept="image/*" class="sr-only" name="photo"></label><p>只在这一页对照用，离开就放掉，不会自动收录。</p>`}</details>
      <p class="lk-fine">选择只在这次有效，点「以后也这样」才会记进「我的审美」。${esc(data.basis)}。</p>`;
    el.querySelector("[name=words]").oninput = (e) => { state.words = e.target.value; save(); el.querySelector("[data-a=copy]").disabled = !(on.length || no.length || state.words); };
    const f = el.querySelector("[name=photo]"); if (f) f.onchange = () => { if (f.files[0]) { carry.photo = f.files[0]; photo = URL.createObjectURL(f.files[0]); draw(false); } };
  }
  const text = () => { const say = (d, x) => valOf(d, x).say, on = Object.entries(state.picks), no = Object.entries(state.nots).flatMap(([d, v]) => v.map((x) => `不要${valOf(d, x).name}`)); return [state.words && `我的原话：${state.words}`, on.length && `【必须做到】\n${on.map(([d, x], n) => `${n + 1}. ${dimOf(d).name}：${say(d, x)}。`).join("\n")}`, no.length && `【不要】${no.join("、")}。`, "【你来决定】其余没提到的地方由你按内容决定，选最能帮观众看懂的做法。"].filter(Boolean).join("\n"); };

  body.onclick = (e) => {
    const b = e.target.closest("button"), s = b?.dataset;
    if (!s) return;
    const two = (x) => x.split(":");
    if (s.medium && s.medium !== state.medium) { state = { ...fresh(s.medium), words: state.words }; return step({}); }
    if (s.like) return step({ anchor: s.like });
    if (s.part) { open = open === s.part ? "" : s.part; return draw(false); }
    if (s.want) { const [d, x] = two(s.want), on = state.picks[d] !== x; return step({ ...pick(d, x, on) }, false); }
    if (s.ban) return step(ban(...two(s.ban)), false);
    if (s.drop) { const [k, d, x] = two(s.drop); return step(k === "ban" ? ban(d, x) : pick(d, x, false), false); }
    if (s.only) return step({ only: s.only });
    if (s.zoom) return zoom(board().items.find((i) => i.id === s.zoom));
    const a = s.a;
    if (a === "back") history.length > 1 ? history.back() : env.go({});
    if (a === "none" || a === "more") step(a === "none" && !Object.keys(state.picks).length ? { anchor: "" } : {});
    if (a === "done") step({ only: "" });
    if (a === "again") { state.seen = []; state.show = []; step({}); }
    if (a === "reset") { state = { ...fresh(state.medium), words: state.words }; step({}); state.past = []; save(); draw(); }
    if (a === "undo" && state.past.length) { const was = state, past = state.past.slice(), last = past.pop(); state = { ...last, past }; open = ""; save(); draw(last.show.join() !== was.show.join() || last.only !== was.only || last.medium !== was.medium); }
    if (a === "copy") copy(ctx, text(), "已复制你选的要求");
    if (a === "use") {
      getMix().rules.filter((r) => r.ref.startsWith("SEE-")).forEach((r) => dropRule(r.ref)); // 只带这次选的
      addRules(Object.entries(state.picks).map(([d, x]) => ({ ref: ref(d, x), name: `${dimOf(d).name}：${valOf(d, x).name}` })));
      patchMix({ exclude: [...new Set([...getMix().exclude, ...Object.entries(state.nots).flatMap(([d, v]) => v.map((x) => valOf(d, x).name))])], note: state.words || getMix().note });
      env.onChoose ? env.onChoose("看图选出的感觉") : openApply(v);
    }
    if (a === "always") { const row = (d, x, sign) => ({ key: `${state.medium}-${d}`, value: x, sign, name: `${dimOf(d).name}：${valOf(d, x).name}` }); rememberDialog(ctx, [...Object.entries(state.picks).map(([d, x]) => row(d, x, 1)), ...Object.entries(state.nots).flatMap(([d, y]) => y.map((x) => row(d, x, -1)))], env.pid); }
    if (a === "keep") { carry.files = [carry.photo]; carry.photo = null; env.go({ r: "new" }); }
    if (a === "unphoto") { URL.revokeObjectURL(photo); photo = ""; carry.photo = null; draw(false); }
  };
  function zoom(i) {
    const back = document.activeElement, d = document.createElement("dialog");
    d.className = "lk-zoomed"; d.setAttribute("aria-label", "放大看");
    d.innerHTML = `<button type="button" class="lk-close">关闭</button><div tabindex="0"><img src="${i.url}" alt="${esc(i.alt || i.name)}"></div><p>${esc(i.name)}，${i.id}，AI 生成${i.tool ? `，工具：${esc(i.tool)}` : ""}</p>`;
    d.querySelector("button").onclick = () => d.close();
    d.addEventListener("close", () => { d.remove(); back?.focus({ preventScroll: true }); });
    document.body.append(d); d.showModal();
  }
  if (!state.show.length && !state.seen.length) { const r = nextRound(board(), state); state.show = r.ids; save(); }
  draw();
}
