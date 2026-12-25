/** S34 创作路径实跑：真的把做法用到两部测试作品里，渲染出来逐帧核对。
 * 用法：node tests/journeys.mjs --root=<隔离工作区> --out=<证据目录> [--only=policy|vlog]
 * 政策解读：只有第 3 镜第 60–119 帧变化，原文、字体、颜色、其他镜头逐像素不变。
 * 任务式 Vlog：拿到回执才打勾，另两项不动；下一场声音先于画面；任务条不挡人和字幕。
 * 没有实拍素材，Vlog 用简图；文件是虚构示例。两处都写在画面上。 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import puppeteer from "puppeteer-core";
import { findChromeExecutable } from "../tools/export_html_video.mjs";

const arg = (k) => (process.argv.find((x) => x.startsWith(`--${k}=`)) || "").slice(k.length + 3);
const only = arg("only"), root = path.resolve(arg("root") || "."), out = path.resolve(arg("out") || "out"), here = path.dirname(fileURLToPath(import.meta.url)), tag = Date.now().toString(36).toUpperCase();
if (!arg("root") || !existsSync(path.join(root, "tools/ops.py")) || root === path.resolve(here, "..")) throw new Error("要用 --root 指明隔离工作区，会新建测试作品");
mkdirSync(out, { recursive: true });
let count = 0; const fails = [], notes = [];
const ok = (name, pass, more = "") => { count++; if (!pass) fails.push(name); notes.push({ name, pass: Boolean(pass), more: String(more).slice(0, 400) }); console.log(`${pass ? "通过" : "失败"}  ${name}${more ? `  ${more}` : ""}`); };
const op = (id, body) => { let t; try { t = execFileSync(path.join(root, ".venv/bin/python"), ["tools/ops.py", "call", id, "--json", JSON.stringify(body)], { cwd: root, encoding: "utf8" }); } catch (e) { t = e.stdout; } const d = JSON.parse(t.slice(t.indexOf("{"))); if (d.ok === false) throw new Error(`${id}: ${JSON.stringify(d).slice(0, 300)}`); return d.metrics?.result ?? d.result ?? d; };
const ff = (...a) => execFileSync("ffmpeg", ["-v", "error", "-y", ...a]);
const browser = await puppeteer.launch({ executablePath: findChromeExecutable(), headless: true, args: ["--allow-file-access-from-files"] });

function project(id, title, w, h, scenes) {
  op("project.create", { projectId: id, title, width: w, height: h, fps: 30, audioPolicy: "optional", timingDriver: "visual" });
  op("project.save_storyboard", { projectId: id, storyboard: { fps: 30, scenes } });
  const dir = path.join(root, "projects", id); mkdirSync(path.join(dir, "assets/fonts"), { recursive: true });
  for (const f of ["NotoSansSC-Regular.otf", "NotoSansSC-Black.otf"]) cpSync(path.join(root, "media/fonts", f), path.join(dir, "assets/fonts", f));
  return dir;
}
async function shots(file, w, h, frames, save) {
  const p = await browser.newPage(); await p.setViewport({ width: w, height: h }); const errors = []; p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(pathToFileURL(file).href); await p.waitForFunction(() => window.__ready === true);
  const rows = {};
  for (const f of frames) { await p.evaluate((t) => window.seekTo(t), f / 30); const png = await p.screenshot(); rows[f] = { sha: createHash("sha256").update(png).digest("hex"), facts: await p.evaluate(() => window.__facts()) }; if (save) writeFileSync(path.join(out, `${save}-${String(f).padStart(3, "0")}.png`), png); }
  await p.close(); if (errors.length) throw new Error(errors.join(" | ")); return rows;
}
const movie = (file, name, seconds, audio) => execFileSync("node", [path.join(here, "../tools/export_html_video.mjs"), "--html", file, "--out", path.join(out, name), "--fps", "30", "--duration", String(seconds), ...(audio ? ["--audio", audio] : [])], { stdio: "pipe" });

async function policy() {
  const id = `P-JP-${tag}`, shot = (n, a, b, scriptText) => ({ shotId: `SH${n}`, startFrame: a, endFrameExclusive: b, scriptText });
  const dir = project(id, "政策解读：闭馆通知", 1920, 1080, [{ sceneId: "SC01", shots: [shot(1, 0, 90, "国庆去图书馆，哪几天会扑空"), shot(2, 90, 180, "看通知原文")] }, { sceneId: "SC02", shots: [shot(3, 180, 360, "10月1日至3日闭馆"), shot(4, 360, 420, "4 日再去")] }]);
  const scope = { level: "range", start: 240, end: 300 }, locks = ["color", "type", "copy", "audio"].map((dim) => ({ dim }));
  const selection = { entries: [{ scope, effect: "E024", rules: [{ ref: "D04-04" }, { ref: "M01-02" }] }], locks, exclude: ["page_flip"] };
  op("look.apply", { projectId: id, baseRevision: 0, selection, requestKey: `journey-${tag}` });
  const brief = JSON.stringify(op("studio.brief", { projectId: id, focus: "sketch" })); writeFileSync(path.join(out, "政策-Agent收到的要求.md"), op("look.context", { projectId: id }).text);
  ok("政策：要求里有动作、范围、锁定和不要翻页，没有整片风格", /从原文准确位置引出副本/.test(brief) && /不要出现：翻页/.test(brief) && /锁定文案/.test(brief) && !/证据型动态杂志|主风格「/.test(brief));
  op("look.ack", { projectId: id, contextSha: op("look.context", { projectId: id }).sha, note: "只在第 3 镜第 60–119 帧牵出原句，两秒内收回，其余不动" });
  op("look.install", { projectId: id, effectId: "E024" });
  const html = readFileSync(path.join(here, "fixtures/journeys/policy.html"), "utf8"), before = path.join(dir, "before.html"), after = path.join(dir, "output_video.html");
  writeFileSync(before, html.replace("const FX = true", "const FX = false")); writeFileSync(after, html);
  const rest = [0, 45, 89, 90, 130, 179, 180, 210, 239, 300, 330, 359, 360, 400, 419], inside = [241, 255, 270, 285, 290, 298];
  const [a, b] = await Promise.all([shots(before, 1920, 1080, [...rest, 240, 270, 299]), shots(after, 1920, 1080, [...rest, 240, 270, 299, ...inside])]);
  await shots(after, 1920, 1080, [239, 240, 270, 299, 300], "政策");
  ok("政策：区间外 15 帧逐像素不变（含第 59、120 帧）", rest.every((f) => a[f].sha === b[f].sha), rest.filter((f) => a[f].sha !== b[f].sha).join());
  ok("政策：区间内看得到标注（第 90 帧）", a[270].sha !== b[270].sha); ok("政策：第 60 帧是起点，和原片接得上", a[240].sha === b[240].sha && b[241].sha !== b[240].sha, "第 60 帧与原片相同，第 61 帧开始划线");
  ok("政策：牵出的字和原文逐字一致", b[270].facts.copied === b[270].facts.quote, b[270].facts.copied);
  movie(after, "政策-成片.mp4", 14); movie(before, "政策-原片.mp4", 14);
  const got = op("look.get", { projectId: id }); op("look.undo", { projectId: id, baseRevision: got.revision });
  const plain = JSON.stringify(op("studio.brief", { projectId: id, focus: "sketch" })); ok("政策：撤销后要求里不再有原句牵出，原片仍可重播", !/从原文准确位置引出副本/.test(plain) && existsSync(path.join(out, "政策-原片.mp4")));
  return id;
}
async function vlog() {
  const id = `P-JV-${tag}`, shot = (n, a, b, scriptText) => ({ shotId: `SH${n}`, startFrame: a, endFrameExclusive: b, scriptText });
  const dir = project(id, "任务式 Vlog：出差第一天", 1080, 1920, [{ sceneId: "SC01", shots: [shot(1, 0, 150, "报案回执先拿到了")] }, { sceneId: "SC02", shots: [shot(2, 150, 300, "箱子还没找到")] }]);
  op("look.apply", { projectId: id, baseRevision: 0, selection: { entries: [{ rules: ["X01-02", "D04-05", "D01-05", "V04-06"].map((ref) => ({ ref })) }], note: "只拿到报案回执，箱子还没找回，只更新第一项" } });
  const text = op("look.context", { projectId: id }).text; writeFileSync(path.join(out, "Vlog-Agent收到的要求.md"), text);
  ok("Vlog：要求里写了没拿到证据不能打勾、要下一场现场声", /没拿到的不能打勾/.test(text) && /下一场的现场声/.test(text));
  const html = path.join(dir, "output_video.html"); cpSync(path.join(here, "fixtures/journeys/vlog.html"), html);
  // 室内底噪到 5.2 秒；车站大厅的人声底噪和提示音从 4.2 秒进
  const wav = path.join(dir, "assets/mix.wav");
  ff("-f", "lavfi", "-i", "anoisesrc=color=brown:amplitude=0.12:duration=5.2:seed=1", "-f", "lavfi", "-i", "anoisesrc=color=pink:amplitude=0.10:duration=5.8:seed=2", "-f", "lavfi", "-i", "sine=f=880:d=0.5", "-f", "lavfi", "-i", "sine=f=660:d=0.8",
    "-filter_complex", "[0]lowpass=f=400,afade=t=out:st=4.8:d=0.4[a];[1]highpass=f=300,afade=t=in:d=0.25,adelay=4200[b];[2]volume=0.35,afade=t=out:st=0.1:d=0.4,adelay=4300[c];[3]volume=0.35,afade=t=out:st=0.2:d=0.6,adelay=4650[d];[a][b][c][d]amix=inputs=4:normalize=0,apad,atrim=0:10[o]", "-map", "[o]", "-ar", "48000", "-ac", "2", wav);
  const r = await shots(html, 1080, 1920, [30, 77, 78, 110, 149, 150, 200, 280]); await shots(html, 1080, 1920, [30, 110, 149, 150, 200], "Vlog");
  ok("Vlog：回执出现在画面里之后才打勾，另两项始终没勾", r[77].facts.done === 0 && r[78].facts.done === 1 && r[280].facts.done === 1);
  const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]; ok("Vlog：任务条不挡人，也不挡字幕", Object.values(r).every(({ facts: f }) => !hit(f.tasks, f.subs) && !hit(f.tasks, f.person)));
  ok("Vlog：画面在第 150 帧切换", r[149].sha !== r[150].sha);
  const level = (from, to) => { const t = execFileSync("sh", ["-c", `ffmpeg -hide_banner -ss ${from} -t ${to - from} -i "${wav}" -af "bandpass=f=880:w=200,volumedetect" -f null - 2>&1`], { encoding: "utf8" }); return Number(t.match(/mean_volume: ([-\d.]+)/)[1]); };
  const early = level(3.4, 4.1), lead = level(4.3, 4.95); ok("Vlog：切画面前 0.8 秒已听到下一场的声音", lead - early > 15, `提示音频段 ${early} → ${lead} dB`);
  movie(html, "Vlog-成片.mp4", 10, wav); return id;
}
const ids = await Promise.allSettled([[policy, "policy"], [vlog, "vlog"]].filter(([, k]) => !only || only === k).map(([f]) => f())); for (const x of ids) if (x.status === "rejected") { fails.push(x.reason.message); console.log(`失败  ${x.reason.message}`); }
await browser.close();
writeFileSync(path.join(out, "核对记录.json"), JSON.stringify({ at: new Date().toISOString(), projects: ids.map((x) => x.value), checks: notes }, null, 1));
console.log(`\n${count - fails.length}/${count} 通过`); process.exit(fails.length ? 1 : 0);
