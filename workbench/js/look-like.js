/** 「我喜欢这几秒」：选喜欢什么 → 看能做出它的样片，换成自己的话 → 加入作品。做不出来的记成下一批要做的。 */
import { looks, esc } from "./look-api.js";
import { openApply } from "./look-apply.js";
import { patchMix } from "./look-mix.js";
import { lookStage, ownWords, transport } from "./look-stage.js";
import { lab } from "./research.js";

const sec = (x) => Math.round(x * 10) / 10;
/** 喜欢哪里：用看得见的说法，不用术语。值对应库里的维度。 */
const PARTS = [["motion", "动的方式"], ["transition", "两个画面怎么接"], ["layout", "画面怎么摆"], ["type", "字的样子"], ["color", "颜色"], ["material", "质感和光"], ["camera", "镜头怎么走"], ["rhythm", "快慢和停顿"], ["sound", "声音怎么配"], ["narrative", "怎么讲"]];

/** from: {ref 资产编号或 WK-0001#c1, at 正看到第几秒, total 总长, range 已经定好的起止, dims 可选的维度} */
export async function openLike(v, from) {
  const { ctx, env, data } = v;
  const total = from.total || 0, at = from.at ?? 0;
  let range = from.range || (total ? [Math.max(0, sec(at - 1.5)), Math.min(sec(total), sec(at + 1.5))] : null);
  if (range && range[1] - range[0] < 0.5) range = [0, sec(total)];
  let dims = [], note = "", found = null, pick = null, words = v.memory.own || "", stage = null, bar = null, aspect = "16:9", saved = false, wanted = false;
  const halt = () => { bar?.stop(); stage?.destroy(); bar = stage = null; };
  ctx.openModal(from.title || "我喜欢这几秒", `<div class="lk-like"></div>`);
  const box = document.querySelector(".lk-like");
  box.closest(".modal-dialog").classList.add("modal-wide");
  const gone = new MutationObserver(() => { if (!box.isConnected) { halt(); gone.disconnect(); } });
  gone.observe(document.body, { childList: true, subtree: true });
  const intent = () => [range && `第 ${range[0]} 到 ${range[1]} 秒`, dims.length && `喜欢：${dims.map((d) => PARTS.find(([k]) => k === d)[1]).join("、")}`, note].filter(Boolean).join("。");

  function choose() {
    halt();
    box.innerHTML = `<form class="lk-like-ask"><fieldset><legend>喜欢哪里？可以多选</legend><div class="lk-like-parts">${PARTS.map(([k, n]) => `<label><input type="checkbox" name="d" value="${k}"${dims.includes(k) ? " checked" : ""}><span>${n}</span></label>`).join("")}</div></fieldset>
      <label>用自己的话说一句（可不填）<input class="input" name="note" maxlength="300" value="${esc(note)}" placeholder="例如：撞上去停的那一下"></label>
      ${range ? `<fieldset class="lk-like-range"><legend>哪几秒</legend><label>从 <input class="input" type="number" name="a" min="0" step="0.1" value="${range[0]}"></label><label>到 <input class="input" type="number" name="b" min="0" step="0.1" value="${range[1]}"></label> 秒</fieldset>` : ""}
      <p class="lk-msg" role="alert"></p><div class="form-foot"><button type="button" class="btn" data-k="keep">${saved ? "已存进研究室" : "只存进研究室"}</button><button class="btn btn-primary">看看能怎么做</button></div></form>`;
    const f = box.querySelector("form");
    f.onchange = f.oninput = read;
    f.onsubmit = async (e) => {
      e.preventDefault();
      const msg = f.querySelector(".lk-msg");
      if (!read()) { msg.textContent = "结束要比开始晚。"; return; }
      if (!dims.length && !note) { msg.textContent = "先选一处，或者写一句。"; return; }
      const go = f.querySelector(".btn-primary"); go.disabled = true;
      try { found = await looks.act("like", { ref: from.ref, dims, note }); pick = found.items[0]?.id || null; await make(); } catch (x) { msg.textContent = x.message; go.disabled = false; }
    };
    f.querySelector("input").focus({ preventScroll: true });
  }
  function read() {
    const f = box.querySelector("form"), g = new FormData(f);
    dims = g.getAll("d"); note = String(g.get("note") || "").trim();
    if (!range) return true;
    const a = Number(g.get("a")), b = Number(g.get("b"));
    if (!(a >= 0 && b > a)) return false;
    range = [sec(a), sec(b)];
    return true;
  }

  /** 有能做的就放给用户看；没有就照实说，并记进下一批。 */
  async function make() {
    halt();
    if (!found.items.length) {
      if (!wanted) { await looks.act("like", { do: "want", ref: from.ref, dims, note, ...(range ? { at: range } : {}) }); wanted = true; }
      box.innerHTML = `<div class="lk-like-none"><h3>现在还做不出这个</h3><p>库里没有能换成你内容的样片。已经记下来，下一批任务会先补它。</p><div class="form-foot"><button type="button" class="btn btn-ghost" data-k="unwant">不用记</button><button type="button" class="btn" data-k="keep">${saved ? "已存进研究室" : "存进研究室"}</button><button type="button" class="btn btn-primary" data-k="back">换个说法再找</button></div></div>`;
      return;
    }
    box.innerHTML = `<div class="lk-like-make"><div class="lk-like-see"><div class="lk-like-stage"></div><div class="lk-transport"></div></div>
      <div class="lk-like-side"><form><label>换成你的话<textarea class="textarea" name="own" rows="3" maxlength="200" placeholder="例如：雨停之前，先别急着走">${esc(words)}</textarea></label><button class="btn">换上看看</button><p class="lk-fine" role="status"></p></form>
      <fieldset><legend>用哪个来做</legend><ul>${found.items.map((i) => `<li><label><input type="radio" name="m" value="${i.id}"${i.id === pick ? " checked" : ""}><img src="${data.samples[i.id]?.poster || ""}" alt="" width="96" height="54"><span><b>${esc(i.name)}</b><small>${esc(i.why)}</small></span></label></li>`).join("")}</ul></fieldset></div></div>
      <div class="form-foot"><button type="button" class="btn btn-ghost" data-k="back">上一步</button><button type="button" class="btn" data-k="keep">${saved ? "已存进研究室" : "存进研究室"}</button><button type="button" class="btn btn-primary" data-k="use">加入作品</button></div>`;
    const say = box.querySelector("[role=status]"), sample = () => data.samples[pick];
    const fill = () => { const r = words ? ownWords(sample(), words) : { params: {}, cut: [], kept: [] }; const texts = sample().params.some((p) => p.type === "text"); say.textContent = !words ? "" : !texts ? "这个样片里没有字，换上的话会写进要求里。" : r.cut.length ? "有的地方放不下，只放了一部分。" : ""; return r.params; };
    aspect = sample().aspects.includes(aspect) ? aspect : sample().aspects[0];
    stage = lookStage(box.querySelector(".lk-like-stage"), { id: pick, title: v.names[pick].name, aspect, params: fill(), onReady: (i) => bar?.setDuration(i.duration) });
    bar = transport(box.querySelector(".lk-transport"), { duration: sample().duration, targets: () => [stage], fullscreen: () => stage.frame });
    box.querySelector("form").onsubmit = (e) => { e.preventDefault(); words = v.memory.own = e.target.own.value.trim(); stage.update({ params: fill() }); };
    box.querySelector("ul").onchange = (e) => { pick = e.target.value; stage.update({ id: pick, title: v.names[pick].name, params: fill() }); };
  }

  /** 只要选中的那几处就只借那几处；没选具体的，或者选的是动效，就整条拿走。 */
  function use() {
    const i = found.items.find((x) => x.id === pick), it = v.names[pick], params = words ? ownWords(data.samples[pick], words).params : {};
    const said = Object.fromEntries(dims.map((d) => [d, i.self && found.said[d] || ""]).filter(([, x]) => x)), whole = it.kind === "style" && !dims.length;
    const text = [words && `内容：${words}`, `想要的效果：${intent()}`].filter(Boolean).join("；").slice(0, 400);
    halt();
    patchMix({ ...(it.kind === "effect" ? { effect: pick, params } : whole ? { style: pick, params } : { borrow: Object.fromEntries((dims.length ? dims : ["motion"]).map((d) => [d, pick])), said }), note: text });
    ctx.closeModal();
    env.onChoose ? env.onChoose(it.name) : openApply(v).catch((x) => ctx.toast(x.message, true));
  }

  async function keep(b) {
    if (saved) return;
    if (box.querySelector(".lk-like-ask")) read();
    const src = found?.source || { name: v.names[from.ref]?.name || from.name || from.ref, url: from.url || "" };
    b.disabled = true;
    try {
      await lab.act("capture", { requestKey: crypto.randomUUID(), title: `${src.name}：喜欢的几秒`.slice(0, 60), intent: intent() || "喜欢这几秒", inputs: [src.url ? { url: src.url } : { text: `创作灵感库 ${from.ref}「${src.name}」${intent()}` }], duplicate: "separate" });
      saved = true; b.textContent = "已存进研究室"; ctx.toast("已存进研究室，说「处理灵感待办」时会接着分析");
    } catch (x) { ctx.toast(x.message, true); }
    b.disabled = false;
  }
  box.onclick = async (e) => {
    const b = e.target.closest("[data-k]"), k = b?.dataset.k;
    if (k === "back") choose();
    if (k === "use") use();
    if (k === "keep") keep(b);
    if (k === "unwant") { try { await looks.act("like", { do: "unwant", ref: from.ref }); ctx.closeModal(); ctx.toast("已去掉"); } catch (x) { ctx.toast(x.message, true); } }
  };
  choose();
}
