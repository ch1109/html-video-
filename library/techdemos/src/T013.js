/* AutoAnimate：脚本只增删或移动节点，位移和淡入淡出全部由 autoAnimate 自动补上。 */
import autoAnimate from "@formkit/auto-animate";
import { cues, html, native } from "./_kit.js";
const node = (cls, text, bg) => { const d = document.createElement("div"); d.className = cls; d.innerHTML = text; if (bg) d.style.background = bg; return d; };
const run = (real, acts) => { const go = cues(acts), sync = native(real); return async (t) => { await go(t); await sync(t); }; }, O = { duration: 480, easing: "cubic-bezier(.3,1.2,.4,1)" };
export const posters = { 1: 1, 2: 1.8, 3: 1.6, 4: 1.2, 5: 1.2 };

// 待办增删
export function d1(root, real) {
  const q = html(root, `#s{position:absolute;inset:0;background:#fef9ef;padding:26px 100px}.r{height:54px;margin-bottom:10px;border-radius:12px;background:#227c9d;color:#fff;font:900 25px/54px "Noto Sans SC";padding:0 22px}.r.new{background:#ff595e}.r.done{background:#c9c5ba;text-decoration:line-through}`, `<div id="s"></div>`), s = q("#s"); ["浇花", "取快递", "修自行车", "买牛奶"].forEach((x) => s.append(node("r", x))); autoAnimate(s, O);
  return run(real, [[0.6, () => s.insertBefore(node("r new", "给妈妈打电话"), s.children[1])], [1.8, () => s.children[2].classList.add("done")], [2.2, () => s.children[2].remove()], [3.2, () => s.prepend(node("r new", "订火车票"))], [4, () => s.lastElementChild.remove()]]);
}

// 自动排序
export function d2(root, real) {
  const D = [["林", 62, "#e76f51"], ["周", 91, "#2a9d8f"], ["陈", 48, "#e9c46a"], ["吴", 85, "#264653"], ["许", 73, "#f4a261"]], q = html(root, `#s{position:absolute;inset:0;background:#fff;padding:20px 30px}.r{height:56px;margin-bottom:9px;display:flex;align-items:center;font:900 26px "Noto Sans SC";gap:16px}.r b{width:30px}.r i{height:44px;border-radius:0 22px 22px 0;color:#fff;font-style:normal;line-height:44px;text-align:right;padding-right:16px}`, `<div id="s"></div>`), s = q("#s"), R = D.map(([n, v, c]) => { const e = node("r", `<b>${n}</b><i style="background:${c};width:${v * 5}px">${v}</i>`); e.v = v; s.append(e); return e; }); autoAnimate(s, { ...O, duration: 900 });
  const sort = (f) => () => [...R].sort(f).forEach((e) => s.append(e)); return run(real, [[1, sort((a, b) => b.v - a.v)], [3.2, sort((a, b) => a.v - b.v)]]);
}

// 问答展开
export function d3(root, real) {
  const Q = [["能退货吗？", "收到后七天内都可以。"], ["多久发货？", "下单当天就发出。"], ["可以开发票吗？", "可以，付款页勾选即可。"]], q = html(root, `#s{position:absolute;inset:0;background:#cdeac0;padding:22px 60px}.q{background:#fff;border-radius:16px;margin-bottom:12px;overflow:hidden;font:900 25px/60px "Noto Sans SC";padding:0 24px;color:#1b4332}.q p{margin:0 0 20px;font:400 21px/30px "Noto Sans SC";color:#40624f}.q u{float:right;text-decoration:none;color:#ff7b54}`, `<div id="s"></div>`), s = q("#s"); Q.forEach(([a]) => s.append(node("q", `<u>＋</u>${a}`))); const E = [...s.children]; autoAnimate(s, O); E.forEach((e) => autoAnimate(e, O));
  const open = (i) => () => { E[i].append(node("", "")); E[i].lastChild.outerHTML = `<p>${Q[i][1]}</p>`; E[i].querySelector("u").textContent = "－"; }, shut = (i) => () => { E[i].querySelector("p").remove(); E[i].querySelector("u").textContent = "＋"; }; return run(real, [[0.6, open(0)], [1.9, open(1)], [3, shut(0)], [3.9, open(2)]]);
}

// 标签筛选
export function d4(root, real) {
  const A = [["苹果", 0], ["菠菜", 1], ["香蕉", 0], ["萝卜", 1], ["葡萄", 0], ["南瓜", 1], ["蓝莓", 0], ["豌豆", 1]], q = html(root, `#s{position:absolute;inset:0;background:#23212b}#t{position:absolute;left:36px;top:22px;display:flex;gap:12px;font:900 22px/44px "Noto Sans SC";color:#aaa3bd}#t b{padding:0 20px;border-radius:22px;border:2px solid #4c4860}#t b.on{background:#fff;color:#23212b}#g{position:absolute;left:36px;top:88px;width:568px;display:grid;grid-template-columns:repeat(4,1fr);gap:14px}.c{height:112px;border-radius:16px;font:900 28px/112px "Noto Sans SC";text-align:center;color:#23212b}`, `<div id="s"><div id="t"><b class="on">全部</b><b>水果</b><b>蔬菜</b></div><div id="g"></div></div>`), g = q("#g"), C = A.map(([n, k]) => { const e = node("c", n, k ? "#7bd389" : "#ff9f6e"); e.k = k; g.append(e); return e; }); autoAnimate(g, O);
  const pick = (k) => () => { [...q("#t").children].forEach((b, i) => b.classList.toggle("on", i === k)); C.forEach((e) => { if (k === 0 || e.k === k - 1) g.append(e); else e.remove(); }); }; return run(real, [[0.8, pick(1)], [2.2, pick(2)], [3.6, pick(0)]]);
}

// 两列搬运
export function d5(root, real) {
  const q = html(root, `#s{position:absolute;inset:0;background:#e0e1f5;display:flex;gap:20px;padding:20px 40px}.col{flex:1;background:#fff;border-radius:18px;padding:14px;font:900 22px "Noto Sans SC"}.col h4{margin:0 0 12px;font-size:22px;color:#4a4e8f}.k{height:46px;line-height:46px;border-radius:10px;margin-bottom:10px;padding:0 18px;background:#ffd6a5}.y .k{background:#b9e6c9}`, `<div id="s"><div class="col x"><h4>进行中</h4></div><div class="col y"><h4>完成</h4></div></div>`), x = q(".x"), y = q(".y"); ["画分镜", "录旁白", "选音乐", "写简介"].forEach((n) => x.append(node("k", n))); y.append(node("k", "定选题")); autoAnimate(x, O); autoAnimate(y, O);
  const move = (i) => () => { const e = x.querySelectorAll(".k")[i], n = e.textContent; e.remove(); y.insertBefore(node("k", n), y.children[1]); }; return run(real, [[0.7, move(1)], [1.9, move(0)], [3.1, move(1)], [4, move(0)]]);
}
