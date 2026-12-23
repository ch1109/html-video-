#!/usr/bin/env node
/**
 * 工作台全栈浏览器 E2E 自动化回归（零 API 费用，基于隔离临时工作区 + fake_external_agent.py + 无头 Chrome）。
 * 工作台不拉起 Agent（ADR-013）：修订走「复制修订指令 → 外部 Agent 经 ops 接口标记 fixed → 工作台对照确认」。
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { findChromeExecutable } from "../tools/export_html_video.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PY = path.join(REPO_ROOT, ".venv/bin/python");
const FAKE_AGENT = path.join(REPO_ROOT, "tests/fixtures/fake_external_agent.py");
const FAKE_TASK_AGENT = path.join(REPO_ROOT, "tests/fixtures/fake_task_agent.py");

function sha256File(p) {
  return crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
}

function setupSandbox() {
  // Fail before launching the browser if Git-ignored font binaries are missing.
  const fontManifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "media/fonts/fonts.json"), "utf8"));
  for (const font of fontManifest.fonts) {
    const src = path.join(REPO_ROOT, font.path);
    assert.ok(fs.existsSync(src), `请按 media/fonts/fonts.json 恢复字体 ${font.path}`);
    assert.equal(sha256File(src), font.sha256, `字体摘要不匹配 ${font.path}`);
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "wb-e2e-"));
  const root = path.join(tmp, "ws");
  fs.mkdirSync(path.join(root, "projects"), { recursive: true });
  fs.mkdirSync(path.join(root, "media/fonts"), { recursive: true });
  fs.mkdirSync(path.join(root, "media/footage"), { recursive: true });
  fs.cpSync(path.join(REPO_ROOT, "scenes/SCN-lightbox-dossier"), path.join(root, "scenes/SCN-lightbox-dossier"), { recursive: true });
  fs.cpSync(path.join(REPO_ROOT, "scenes/SCN-lightbox-steps"), path.join(root, "scenes/SCN-lightbox-steps"), { recursive: true });
  fs.cpSync(path.join(REPO_ROOT, "scenes/SCN-lightbox-balance"), path.join(root, "scenes/SCN-lightbox-balance"), { recursive: true });
  fs.symlinkSync(path.join(REPO_ROOT, "tools"), path.join(root, "tools"));
  // 工具箱页读开源工具目录（只读）
  fs.cpSync(path.join(REPO_ROOT, "system/toolbox/catalog.json"), path.join(root, "system/toolbox/catalog.json"));
  const gsapSrc = path.join(REPO_ROOT, "node_modules/gsap/dist/gsap.min.js");
  const gsapDst = path.join(root, "node_modules/gsap/dist/gsap.min.js");
  fs.mkdirSync(path.dirname(gsapDst), { recursive: true });
  fs.cpSync(gsapSrc, gsapDst);
  fs.cpSync(path.join(REPO_ROOT, "styles/STYLE-002/versions/1.0.0"), path.join(root, "styles/STYLE-002/versions/1.0.0"), { recursive: true });
  fs.cpSync(path.join(REPO_ROOT, "styles/STYLE-003/candidates/0.1.0"), path.join(root, "styles/STYLE-003/candidates/0.1.0"), { recursive: true });
  // 新增 1 个无外部证据依赖的干净候选风格用于 W3 晋升 L5 E2E 实测
  const candDir = path.join(root, "styles/STYLE-E2E-CAND/candidates/0.1.0");
  fs.cpSync(path.join(REPO_ROOT, "styles/STYLE-003/candidates/0.1.0"), candDir, { recursive: true });
  fs.rmSync(path.join(candDir, "tokens.evidence.json"), { force: true });
  const candTok = JSON.parse(fs.readFileSync(path.join(candDir, "tokens.json"), "utf-8"));
  candTok.id = "STYLE-E2E-CAND";
  candTok.version = "0.1.0";
  candTok.status = "draft";
  fs.writeFileSync(path.join(candDir, "tokens.json"), JSON.stringify(candTok, null, 2));
  fs.mkdirSync(path.join(root, "registry"), { recursive: true });
  for (const fn of ["NotoSansSC-Regular.otf", "NotoSansSC-Black.otf", "fonts.json"]) {
    const src = path.join(REPO_ROOT, "media/fonts", fn);
    if (fs.existsSync(src)) fs.cpSync(src, path.join(root, "media/fonts", fn));
  }

  // 生成 1 个合法测试 PNG 素材供 #mp-search 测试
  const tinyPng = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAADUlEQVR4nGP4z8CABwAB/wABuJ4jkgAAAABJRU5ErkJggg==",
    "base64"
  );
  fs.writeFileSync(path.join(root, "media/footage/AST-ALPHA.png"), tinyPng);
  fs.writeFileSync(path.join(root, "media/footage/AST-BETA.png"), tinyPng);
  fs.writeFileSync(
    path.join(root, "media/catalog.json"),
    JSON.stringify({
      assets: [
        { id: "AST-ALPHA", type: "image", path: "media/footage/AST-ALPHA.png", license: "commercial-ok", tags: ["obsidian"] },
        { id: "AST-BETA", type: "image", path: "media/footage/AST-BETA.png", license: "commercial-ok", tags: ["paper"] },
      ],
    }, null, 2)
  );

  // 预置 1 个可播放成片项目 PROJECT-E2E-REV 用于审片→修订→对照→批准闭环
  const revProj = path.join(root, "projects/PROJECT-E2E-REV");
  for (const sub of ["composition", "plan", "exports", "checks", "previews", "review"]) {
    fs.mkdirSync(path.join(revProj, sub), { recursive: true });
  }
  fs.writeFileSync(path.join(revProj, "composition/index.html"), "<html><body>init</body></html>\n");
  fs.writeFileSync(path.join(revProj, "plan/storyboard.json"), JSON.stringify({
    fps: 30,
    scenes: [{ sceneId: "SC01", title: "开场", shots: [{ shotId: "S001", startFrame: 0, endFrameExclusive: 60 }] }],
  }, null, 2));
  const v1 = path.join(revProj, "exports/v001.mp4");
  execFileSync("ffmpeg", [
    "-v", "error", "-y", "-f", "lavfi", "-i", "color=c=#18181B:s=360x640:d=2:r=30",
    "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-shortest",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", v1,
  ]);
  const v1Sha = sha256File(v1);
  // S12：带透明母版与三底联系表，审片页应出现对应下载入口
  const v1Mov = path.join(revProj, "exports/v001.mov");
  execFileSync("ffmpeg", [
    "-v", "error", "-y", "-f", "lavfi", "-i", "color=c=red@0.5:s=360x640:d=2:r=30,format=rgba",
    "-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le", v1Mov,
  ]);
  fs.writeFileSync(path.join(revProj, "checks/alpha-sheet-v001.png"), tinyPng);
  fs.writeFileSync(path.join(revProj, "checks/output.json"), JSON.stringify({
    tool: "check_output",
    status: "pass",
    metrics: { sha256: v1Sha },
    checks: [{ name: "spec", state: "pass", value: "360x640" }],
  }));
  fs.writeFileSync(path.join(revProj, "previews/contact-sheet.png"), tinyPng);
  fs.writeFileSync(path.join(revProj, "project.json"), JSON.stringify({
    projectId: "PROJECT-E2E-REV",
    title: "E2E 审片闭环项目",
    status: "awaiting_review",
    engine: "hyperframes",
    timingDriver: "visual",
    delivery: { width: 360, height: 640, fps: 30, audio: "none" },
    exports: [{ version: "v001", path: "exports/v001.mp4", sha256: v1Sha,
      alphaMaster: { path: "exports/v001.mov", sha256: sha256File(v1Mov), codec: "prores", profile: "4444" } }],
    statusHistory: [{ status: "awaiting_review", at: "2026-12-07T00:00:00" }],
  }, null, 2));

  // S13-P2：无脚本的新项目，用于「导入配音 → 自动响度归一（派生副本、原件不改）」
  const voiceProj = path.join(root, "projects/PROJECT-E2E-VOICE");
  fs.mkdirSync(path.join(voiceProj, "plan"), { recursive: true });
  fs.writeFileSync(path.join(voiceProj, "plan/storyboard.json"), JSON.stringify({
    fps: 30, scenes: [{ sceneId: "SC01", title: "开场", shots: [{ shotId: "S001", startFrame: 0, endFrameExclusive: 60 }] }],
  }, null, 2));
  fs.writeFileSync(path.join(voiceProj, "project.json"), JSON.stringify({
    projectId: "PROJECT-E2E-VOICE", title: "E2E 配音导入", status: "draft", engine: "hyperframes",
    timingDriver: "voice", delivery: { width: 360, height: 640, fps: 30, audio: "voice" },
  }, null, 2));
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=330:duration=1.5",
    "-af", "volume=-30dB", path.join(root, "e2e-voice.wav")]);

  // S14-J9：最小导演直写工程，带 AVS:CUES / AVS:TEXT 可调块与一个已导出版本
  const j9 = path.join(root, "projects/PROJECT-E2E-J9");
  for (const sub of ["plan", "exports", "review"]) fs.mkdirSync(path.join(j9, sub), { recursive: true });
  fs.writeFileSync(path.join(j9, "output_video.html"), `<!doctype html><html><head><meta charset="utf-8">
<style>html,body{margin:0;width:360px;height:640px;background:#111;color:#eee;font:40px sans-serif}#n{position:absolute;top:280px;left:150px;opacity:0}</style>
</head><body><div id="n">30</div><script>
  /* AVS:CUES */
  const CUES = {
    "num_in": {"t": 2.5, "label": "数字出现", "scene": "SC02"}
  };
  /* /AVS:CUES */
  /* AVS:TEXT */
  const TEXT = {
    "num": {"v": "30", "label": "数字", "scene": "SC02", "maxLen": 4}
  };
  /* /AVS:TEXT */
  window.seekTo = function (sec) {
    const n = document.getElementById("n");
    n.textContent = TEXT.num.v;
    n.style.opacity = sec >= CUES.num_in.t ? 1 : 0;
  };
  window.seekTo(0); window.__ready = true;
</script></body></html>
`);
  fs.writeFileSync(path.join(j9, "plan/storyboard.json"), JSON.stringify({
    fps: 30,
    scenes: [
      { sceneId: "SC01", title: "铺垫", shots: [{ shotId: "S001", startFrame: 0, endFrameExclusive: 60 }] },
      { sceneId: "SC02", title: "数字", shots: [{ shotId: "S002", startFrame: 60, endFrameExclusive: 120 }] },
    ],
  }, null, 2));
  const j9v1 = path.join(j9, "exports/v001.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=#111111:s=360x640:d=4:r=30",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", j9v1]);
  fs.writeFileSync(path.join(j9, "project.json"), JSON.stringify({
    projectId: "PROJECT-E2E-J9", title: "E2E 单镜头精修", status: "awaiting_review", engine: "html-director",
    timingDriver: "visual", delivery: { width: 360, height: 640, fps: 30, audio: "none" },
    exports: [{ version: "v001", path: "exports/v001.mp4", sha256: sha256File(j9v1),
      // 真实工程指纹：页头才能判断「正在编辑 v001 对应的工程」→ 改动后「出新版本」
      compositionFingerprint: execFileSync(PY, ["-c", "import sys; from pathlib import Path; from tools._fingerprint import director_fingerprint; print(director_fingerprint(Path(sys.argv[1])))", j9], { cwd: REPO_ROOT }).toString().trim() }],
    statusHistory: [{ status: "awaiting_review", at: "2026-12-10T00:00:00" }],
  }, null, 2));

  // S15：横屏导演工程（看片 / 确认修改 / 验收下载 / 画框比例），复用 J9 的页面结构
  const s15 = path.join(root, "projects/PROJECT-E2E-S15");
  for (const sub of ["plan", "exports", "review"]) fs.mkdirSync(path.join(s15, sub), { recursive: true });
  fs.writeFileSync(path.join(s15, "output_video.html"), fs.readFileSync(path.join(j9, "output_video.html"), "utf-8")
    .replace("width:360px;height:640px", "width:640px;height:360px").replace("top:280px;left:150px", "top:140px;left:290px"));
  fs.copyFileSync(path.join(j9, "plan/storyboard.json"), path.join(s15, "plan/storyboard.json"));
  const s15v1 = path.join(s15, "exports/v001.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=#223344:s=640x360:d=4:r=30",
    "-f", "lavfi", "-i", "sine=frequency=220:duration=4", "-c:a", "aac",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", s15v1]);
  fs.mkdirSync(path.join(s15, "checks"));
  fs.writeFileSync(path.join(s15, "checks/output.json"), JSON.stringify({
    status: "needs-review", metrics: { sha256: sha256File(s15v1), frames: 120 },
    checks: [{ name: "decode", state: "pass" },
      {name:"audio-events",state:"needs-review",value:[{kind:"level",frame:60,end:61}]}],
  }));
  fs.writeFileSync(path.join(s15, "project.json"), JSON.stringify({
    projectId: "PROJECT-E2E-S15", title: "E2E 横屏看片", status: "awaiting_review", engine: "html-director",
    timingDriver: "visual", delivery: { width: 640, height: 360, fps: 30, audio: "required" },
    exports: [{ version: "v001", path: "exports/v001.mp4", sha256: sha256File(s15v1), changes: "第一版",
      compositionFingerprint: execFileSync(PY, ["-c", "import sys; from pathlib import Path; from tools._fingerprint import director_fingerprint; print(director_fingerprint(Path(sys.argv[1])))", s15], { cwd: REPO_ROOT }).toString().trim() }],
    statusHistory: [{ status: "awaiting_review", at: "2026-12-10T00:00:00" }],
  }, null, 2));

  execFileSync(PY, ["-c", `
import json, sys
from pathlib import Path
from tools import project_timeline
p = Path(sys.argv[1])
cfg = json.loads((p / "project.json").read_text())
project_timeline.save_snapshot(p, cfg["exports"][0], project_timeline.timeline_content(p, cfg))
(p / "project.json").write_text(json.dumps(cfg))
`, s15], { cwd: REPO_ROOT });

  return { tmp, root, revProj };
}

function startWorkbench(root) {
  return new Promise((resolve, reject) => {
    const proc = spawn(PY, [path.join(REPO_ROOT, "tools/workbench.py"), "--port", "0", "--root", root], {
      cwd: REPO_ROOT,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    const timer = setTimeout(() => reject(new Error(`工作台启动超时:\n${out}`)), 15000);
    proc.stdout.on("data", (d) => {
      out += d.toString();
      const m = out.match(/http:\/\/127\.0\.0\.1:(\d+)/);
      if (m) {
        clearTimeout(timer);
        resolve({ proc, url: m[0] });
      }
    });
    proc.stderr.on("data", (d) => { out += d.toString(); });
    proc.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`工作台提前退出 (${code}):\n${out}`));
    });
  });
}

async function run() {
  const sbx = setupSandbox();
  const { proc, url } = await startWorkbench(sbx.root);
  // 以 Agent 身份调操作接口（与 MCP / ops.py 同一注册表）
  const opsCall = (op, args) => JSON.parse(execFileSync(PY, ["-c", [
    "import json, sys", "from pathlib import Path", `sys.path.insert(0, ${JSON.stringify(REPO_ROOT)})`,
    "from tools import ops_registry as reg",
    "print(json.dumps(reg.call(sys.argv[1], json.loads(sys.argv[2]), reg.Ctx(root=Path(sys.argv[3]), caller='test')), ensure_ascii=False, default=str))",
  ].join("\n"), op, JSON.stringify(args), sbx.root]).toString());
  const browser = await puppeteer.launch({
    executablePath: findChromeExecutable(),
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });

  const consoleErrors = [];
  const pageErrors = [];
  let page = null;

  try {
    page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // 0. S15-J11：默认首页是「待我处理」，高级功能常显
    await page.goto(url, { waitUntil: "networkidle0" });
    await page.waitForFunction(() => location.hash === "#inbox" && document.querySelector(".page-h"));
    assert.equal((await page.$$(".nav-item")).length, 6, "S30：导航 6 项（新增风格与动效）");

    // 1. 作品管理（高级功能）新建项目：直接打开旧地址
    await page.goto(`${url}/#projects`, { waitUntil: "networkidle0" });
    await page.waitForSelector("#tb-new");
    await page.click("#tb-new");
    await page.waitForSelector("#new-proj-form");
    await page.evaluate(() => {
      const f = document.getElementById("new-proj-form");
      f.elements.projectId.value = "PROJECT-E2E-1";
      f.elements.title.value = "E2E 新建项目";
      f.elements.timingDriver.value = "visual";
      f.elements.audioPolicy.value = "none";
      f.elements.styleRef.value = "STYLE-002@1.0.0";
      f.elements.script.value = "开场测试文案";
    });
    await page.click('#new-proj-form button[type="submit"]');
    await page.waitForSelector("#sb-save-btn");

    // 2. 分镜页 Scene 级配方绑定 + 填充 short 示例 + 私有素材弹窗筛选 + 保存
    await page.select("#inp-recipe-ref", "SCN-lightbox-dossier@0.1.0");
    await page.waitForSelector("#sb-fill-short");
    await page.click("#sb-fill-short");
    await page.waitForSelector('[data-pick-media-for]');
    await page.evaluate(() => document.querySelector('[data-pick-media-for]').click());
    await page.waitForSelector("#mp-search");
    await page.type("#mp-search", "ALPHA");
    const visibleCards = await page.evaluate(() =>
      Array.from(document.querySelectorAll("#mp-grid [data-pick-path]")).filter((el) => el.style.display !== "none").length
    );
    assert.equal(visibleCards, 1, "#mp-search 应仅保留匹配的 1 个素材");
    await page.click("#modal-close");
    await page.click("#sb-save-btn");
    await page.waitForFunction(() => document.body.innerText.includes("校验通过") || document.body.innerText.includes("storyboard.json"));
    const savedSb = JSON.parse(fs.readFileSync(path.join(sbx.root, "projects/PROJECT-E2E-1/plan/storyboard.json"), "utf-8"));
    assert.equal(savedSb.scenes[0].recipeRef, "SCN-lightbox-dossier@0.1.0");
    assert.ok(savedSb.scenes[0].params && savedSb.scenes[0].params.headline, "参数必须保存在 Scene 级");

    // 3. 审片页：视频不销毁重建验证 + 打点批注 + 复制修订指令 + 外部 Agent 修订 + 并排切音轨 + 确认 + 批准
    await page.goto(`${url}/#review/PROJECT-E2E-REV`, { waitUntil: "networkidle0" });
    await page.waitForSelector("#rv-video-main");
    await page.evaluate(() => { document.querySelector("#rv-video-main").__e2eSentinel = "alive"; });
    await page.waitForSelector('#rv-header-actions [data-variant="alpha"]');
    const variantHrefs = await page.$$eval("#rv-header-actions [data-variant]", (els) => els.map((e) => `${e.dataset.variant} ${e.getAttribute("href")}`));
    assert.deepEqual(variantHrefs, [
      "alpha /files/projects/PROJECT-E2E-REV/exports/v001.mov",
      "alpha-sheet /files/projects/PROJECT-E2E-REV/checks/alpha-sheet-v001.png",
    ], "S12：审片页应给出透明母版下载与三底联系表链接");

    await page.click("#rv-btn-safezone");
    await page.click('[data-rate="1.5"]');
    await page.type("#fb-comment-input", "标题卡片亮度偏暗需要提亮");
    await page.click('#fb-form button[type="submit"]');
    await page.waitForSelector('[data-fb-pick="FB-001"]');
    await page.click('[data-fb-pick="FB-001"]');

    const sentinel = await page.evaluate(() => document.querySelector("#rv-video-main")?.__e2eSentinel);
    assert.equal(sentinel, "alive", "安全区/倍速/提交批注/勾选批注绝不能重建 <video>");

    // 复制修订指令（只含选中的批注，并写明闭环做法）
    await browser.defaultBrowserContext().overridePermissions(url, ["clipboard-read", "clipboard-write"]);
    await page.click("#fb-handoff");
    // 剪贴板可用时出提示；不可用时界面退回弹窗显示全文（两种都是正常路径）
    await page.waitForFunction(() => document.body.innerText.includes("已复制修订指令")
      || document.querySelector("#modal-backdrop:not([hidden]) pre"), { timeout: 10000 });
    const handoff = await page.evaluate(async () => {
      const pre = document.querySelector("#modal-backdrop:not([hidden]) pre");
      return pre ? `[modal]${pre.textContent}` : navigator.clipboard.readText();
    });
    console.error(`E2E_HANDOFF_PATH: ${handoff.startsWith("[modal]") ? "modal" : "clipboard"}`);
    if (handoff.startsWith("[modal]")) await page.click("#modal-close");
    assert.ok(handoff.includes("FB-001") && handoff.includes("feedback.mark") && handoff.includes("标题卡片亮度偏暗"), handoff);

    // 用户把指令交给自己的 Agent；这里用 fake_external_agent.py 走同一套 ops 接口模拟它修完一轮
    execFileSync(PY, [FAKE_AGENT, "--root", sbx.root, "--project", "PROJECT-E2E-REV", "--ids", "FB-001"]);

    // S15-J3/J12：任务在对话里交给 Agent（这里用操作接口模拟 Agent 记单），网页只同步显示，没有下单表单
    const reviewUrl = page.url();
    opsCall("task.create", { title: "标题卡提亮", brief: "把标题卡片调亮，其余不变。", aspect: "16:9" });
    await page.click('.nav-item[data-route="tasks"]');
    await page.waitForFunction(() => (document.querySelector(".task-card")?.innerText || "").includes("等待接手"));
    assert.equal(await page.$("#task-form"), null, "S15：任务进度页不应再有下单表单");
    await page.click(".task-card [data-work]");
    await page.waitForSelector("#say-text");
    const startLine = await page.$eval("#say-text", (el) => el.textContent);
    assert.match(startLine, /^请制作任务 TASK-\d{8}-\d{2}《标题卡提亮》/, "未开工的任务应给出可复制的一句话");
    await page.click("#say-ok");
    const taskOut = JSON.parse(execFileSync(PY, [FAKE_TASK_AGENT, "--root", sbx.root, "--project", "PROJECT-E2E-REV",
      "--version", "v002"]).toString());
    assert.equal(taskOut.status, "delivered");
    opsCall("task.note", { taskId: taskOut.taskId, text: "E2E 进展：标题卡已提亮" });
    // 不刷新页面：5 秒轮询内同步出交付状态、Agent 交付说明与进展记录
    await page.waitForFunction(() => {
      const t = document.querySelector(".task-card")?.innerText || "";
      return t.includes("改好了 1 处，等你确认") && t.includes("交付第 2 版") && t.includes("E2E 进展：标题卡已提亮");
    }, { timeout: 15000 });
    const steps = await page.$$eval(".task-card .steps7 li", (els) => els.map((e) => e.className));
    assert.deepEqual(steps, ["ok", "ok", "ok", "ok", "ok", "wait", ""], "交付后七步进度应停在「等你看」");
    // S16-A6：交付后卡片显示用时（从任务单时间推算），时间线的交付记录带「这一版用了…」
    const timingLine = await page.$eval(".task-card .task-timing", (el) => el.textContent);
    assert.match(timingLine, /^从交代到第 2 版，用了/, `交付后应显示用时：${timingLine}`);
    const tlSpan = await page.$eval(".task-card .tl-span", (el) => el.textContent);
    assert.match(tlSpan, /^这一版用了/, tlSpan);
    // S29：有改动待确认时，主操作直接进确认页
    await page.click(".task-card [data-work]");
    await page.waitForSelector("#cf-ok");
    await page.evaluate(() => { location.hash = "#watch/PROJECT-E2E-REV?from=tasks"; });
    await page.waitForSelector("#wz-decide");
    assert.ok(page.url().includes("#watch/PROJECT-E2E-REV"), page.url());
    const decideText = await page.$eval("#wz-decide", (el) => el.innerText);
    assert.ok(decideText.includes("确认改动（1 处）"), `Agent 改好的意见应先确认：${decideText}`);
    await page.goto(reviewUrl, { waitUntil: "networkidle0" });
    await page.waitForSelector("#rev-compare", { timeout: 25000 });
    const revCard = await page.$eval(".rev-card", (el) => el.innerText);
    assert.ok(revCard.includes("FIX-v002") && revCard.includes("v001 → v002"), revCard);

    // 进入并排对照，验证默认右侧新版有声且可切换左右音轨
    await page.click("#rev-compare");
    await page.waitForSelector("#rv-video-b");
    // 经任务页 SPA 跳转进来时对照视频刚挂载，等默认「听右」状态落定再断言
    await page.waitForFunction(() => document.querySelector("#rv-video-b")?.muted === false, { timeout: 3000 }).catch(() => {});
    const initMuted = await page.evaluate(() => ({
      a: document.querySelector("#rv-video-a")?.muted,
      b: document.querySelector("#rv-video-b")?.muted,
    }));
    assert.equal(initMuted.a, true);
    assert.equal(initMuted.b, false);
    // SPA 跳转进来时视频元数据加载会让布局继续变动，坐标点击可能落空；这里直接触发按钮
    await page.$eval('[data-cmp-audio="left"]', (el) => el.click());
    const leftMuted = await page.evaluate(() => ({
      a: document.querySelector("#rv-video-a")?.muted,
      b: document.querySelector("#rv-video-b")?.muted,
    }));
    assert.equal(leftMuted.a, false);
    assert.equal(leftMuted.b, true);

    // 确认已修好
    await page.click('#rv-compare-bar-host [data-fb-set="FB-001"][data-to="verified"]');

    // W3b：质检结论 → 跳帧（从对照切回单片并定位）→ 按 C 设封面 → 勾选知情后批准
    // 侧栏会因批注状态更新而重绘，用页面内点击避免拿到已脱离文档的旧节点
    const domClick = (sel) => page.waitForFunction((q) => {
      const el = document.querySelector(q);
      if (!el) return false;
      el.click();
      return true;
    }, {}, sel);
    await domClick('#rv-side-tabs [data-tab="checks"]');
    await page.waitForSelector(".qc-verdict-headline");
    const headline = await page.$eval(".qc-verdict-headline", (el) => el.textContent.trim());
    assert.equal(headline, "需要你看 2 处");
    const qcText = await page.$eval("#rv-side-host", (el) => el.innerText);
    assert.ok(qcText.includes("首帧") && qcText.includes("空帧") && !qcText.includes('"startFrame"'), "质检页应显示中文解释而非原始 JSON");
    await domClick('[data-qc-jump="0"]');
    await page.waitForSelector("#rv-video-main");
    await page.waitForFunction(() => (document.querySelector("#rv-tc-readout")?.title || "") === "第 0 帧");
    const verSel = await page.$eval("#wz-ver", (el) => el.options[el.selectedIndex].textContent);
    assert.ok(verSel.startsWith("第 2 版"), `跳帧应定位到质检对应的版本，实际：${verSel}`);
    await page.locator("#rv-step-fwd").click();
    await page.locator("#rv-step-fwd").click();
    await page.keyboard.press("c");
    const coverJson = path.join(sbx.revProj, "review/cover.json");
    for (let i = 0; i < 50 && !fs.existsSync(coverJson); i += 1) await new Promise((r) => setTimeout(r, 100));
    const cover = JSON.parse(fs.readFileSync(coverJson, "utf-8")).current;
    assert.equal(cover.version, "v002");
    assert.ok(cover.frame >= 1 && cover.frame <= 3, `封面帧应为当前帧附近，实际：${cover.frame}`);

    // S29：验收只在看片页，专业工具里不再有第二个入口
    assert.equal(await page.$("#rv-btn-approve"), null);
    await page.click("#rv-back");
    await page.waitForSelector("#wz-accept");
    await page.evaluate(() => document.querySelector("#wz-accept").click());
    await page.waitForSelector("#ac-form");
    assert.equal(await page.$eval("#ac-submit", (el) => el.disabled), true, "未勾选看完不能提交");
    await page.click("#ac-ok");
    await page.click("#ac-submit");
    await page.waitForSelector("#dl-done");
    await page.click("#dl-done");
    await page.click('#work-shell .more-menu summary');
    await page.click('#work-shell [data-step="pro"]');
    await page.waitForSelector("#rv-side-tabs");
    const acceptedTask = JSON.parse(fs.readFileSync(path.join(sbx.root, "tasks", `${taskOut.taskId}.json`), "utf-8"));
    assert.equal(acceptedTask.status, "accepted", "审片页批准成片时应同时验收关联任务");

    const finalProj = JSON.parse(fs.readFileSync(path.join(sbx.projDir || sbx.revProj, "project.json"), "utf-8"));
    assert.equal(finalProj.status, "approved");
    assert.equal(finalProj.approval.version, "v002");
    assert.equal(finalProj.approval.sha256, finalProj.exports[1].sha256);
    assert.deepEqual(finalProj.approval.acknowledged, ["output.json:first-frame", "output.json:blank-run"]);

    // 4. W3 审片右侧「交付与分诊」Tab：生成正式交付包 + ZIP 下载校验 + 6 类归因分布
    await page.click('#rv-side-tabs [data-tab="delivery"]');
    await page.waitForSelector("#rv-deliver-official");
    await page.waitForFunction(() => (document.getElementById("rv-triage-panel")?.innerText || "").includes("local-project"));
    await page.click("#rv-deliver-official");
    await page.waitForFunction(() => document.body.innerText.includes("下载 ZIP"));
    const zipHref = await page.evaluate(() => document.querySelector('a[download$="-delivery.zip"]')?.getAttribute("href") || "");
    assert.ok(zipHref.startsWith("/files/projects/PROJECT-E2E-REV/deliverables/"), `期望 ZIP 下载链接，实际：${zipHref}`);
    const zipOk = await page.evaluate(async (href) => (await fetch(href)).status === 200, zipHref);
    const bundleDir = path.join(sbx.root, path.dirname(zipHref.replace(/^\/files\//, "")));
    assert.ok(fs.existsSync(path.join(bundleDir, "01-video/cover.png")), "交付包应包含同版本封面 cover.png");
    assert.ok(fs.readFileSync(path.join(bundleDir, "DELIVERY.md"), "utf-8").includes("## 质检结论"));
    const coverPanel = await page.$eval("#rv-side-host", (el) => el.innerText);
    assert.ok(coverPanel.includes("随交付包导出"), "交付页应显示封面缩略图与状态");
    assert.equal(zipOk, true, "ZIP 归档接口应当可正常下载 (200)");
    const triageHasLocal = await page.evaluate(() => (document.getElementById("rv-triage-panel")?.innerText || "").includes("local-project"));
    assert.equal(triageHasLocal, true, "六类归因分诊面板应显示归因统计");

    // 5. W3 「资产与基因库 → 风格系统」：将候选风格晋升为 L5 不可变正式版
    await page.goto(`${url}/#assets`, { waitUntil: "networkidle0" });
    await page.waitForSelector('[data-promote-style="STYLE-E2E-CAND@0.1.0"]');
    await page.click('[data-promote-style="STYLE-E2E-CAND@0.1.0"]');
    await page.waitForSelector("#promote-style-form");
    await page.evaluate(() => {
      const f = document.getElementById("promote-style-form");
      f.elements.approver.value = "e2e-reviewer";
      f.elements.reason.value = "E2E 晋升验收";
      document.getElementById("prm-confirm-lock").checked = true;
    });
    await page.click("#prm-submit");
    // 版本号显示在版本切换里，风格编号只在悬停提示（S15 用语表）
    await page.waitForSelector('[data-style-ver="STYLE-E2E-CAND"][data-ref="STYLE-E2E-CAND@1.0.0"]');
    // 只看界面文字（版本切换、状态、标题），风格说明是内容，原样显示
    const promotedText = await page.$eval("#style-card-STYLE-E2E-CAND", (el) =>
      [...el.querySelectorAll(".style-vers, .status-pill, .section-title, .style-main")].map((n) => n.innerText).join(" | "));
    assert.ok(promotedText.includes("正式版（不能再改）"), "晋升版本应展示正式版锁定状态（S15 大白话）");
    assert.ok(!/STYLE-E2E-CAND|L5|候选/.test(promotedText), `风格卡不应出现编号或旧说法：${promotedText}`);
    const libTabs = await page.$eval("#ast-subtabs", (el) => el.innerText);
    assert.ok(libTabs.includes("镜头模板") && libTabs.includes("我的素材") && !libTabs.includes("工具箱"), `素材库标签应为大白话且不含工具箱：${libTabs}`);

    // 6. W2 从脚本到首版闭环：新建 PROJECT-E2E-W2 → 智能拆幕配参 → 首版向导 stopAfter="check"
    const screenshotDir = process.env.E2E_SCREENSHOT_DIR ? path.resolve(process.env.E2E_SCREENSHOT_DIR) : "";
    if (screenshotDir) {
      fs.mkdirSync(screenshotDir, { recursive: true });
    }

    await page.goto(`${url}/#projects`, { waitUntil: "networkidle0" });
    await page.waitForSelector("#tb-new");
    await page.click("#tb-new");
    await page.waitForSelector("#new-proj-form");
    await page.evaluate(() => {
      const f = document.getElementById("new-proj-form");
      f.elements.projectId.value = "PROJECT-E2E-W2";
      f.elements.title.value = "W2 首版闭环项目";
      f.elements.aspect.value = "1080x1920";
      f.elements.engine.value = "hyperframes";
      f.elements.timingDriver.value = "visual";
      f.elements.audioPolicy.value = "none";
      f.elements.styleRef.value = "STYLE-002@1.0.0";
      f.elements.script.value = "第一幕开场说明核心问题。\n\n第二幕展示最终对比结论。";
      f.elements.starter.checked = false;
    });
    await page.click('#new-proj-form button[type="submit"]');
    await page.waitForSelector("#sb-pipeline-strip");
    await page.waitForFunction(() => {
      const strip = document.getElementById("sb-pipeline-strip");
      return strip && !strip.innerText.includes("正在检测流程进度") && strip.querySelectorAll(".pipeline-step").length === 7;
    });

    // 智能拆幕配参
    await page.click("#sb-btn-draft-sb");
    await page.waitForFunction(() => document.body.innerText.includes("分好了："));
    await page.waitForFunction(() => {
      const steps = document.querySelectorAll("#sb-pipeline-strip .pipeline-step");
      return steps.length === 7 && steps[3].classList.contains("is-done") && document.body.innerText.includes("2 幕 · 2 个镜头");
    });
    const draftedSb = JSON.parse(fs.readFileSync(path.join(sbx.root, "projects/PROJECT-E2E-W2/plan/storyboard.json"), "utf-8"));
    assert.equal(draftedSb.scenes.length, 2, "智能拆幕应生成 2 幕");
    let prevEnd = 0;
    for (const sc of draftedSb.scenes) {
      assert.ok(String(sc.recipeRef || "").startsWith("SCN-lightbox-"), `Scene 应绑定兼容 STYLE-002 的配方: ${sc.recipeRef}`);
      assert.ok(sc.params && typeof sc.params === "object" && Object.keys(sc.params).length > 0, "Scene 级 params 必须非空");
      for (const sh of sc.shots || []) {
        assert.equal(sh.recipeRef, undefined, "禁止在 Shot 级写入 recipeRef");
        assert.equal(sh.params, undefined, "禁止在 Shot 级写入 params");
        assert.equal(sh.startFrame, prevEnd, "镜头帧区间必须连续无缺口");
        assert.ok(sh.endFrameExclusive > sh.startFrame, "镜头结束帧必须大于起始帧");
        prevEnd = sh.endFrameExclusive;
      }
    }

    // S11-T2.1：草拟只填脚本里有的内容，其余标「〔待填〕」；这里模拟导演补写后保存
    const holeCount = JSON.stringify(draftedSb).split("〔待填〕").length - 1;
    console.log(`E2E_PLACEHOLDERS ${holeCount}`);
    if (holeCount > 0) {
      const saved = await page.evaluate(async (sbJson) => {
        const fill = (v) => Array.isArray(v) ? v.map(fill)
          : (v && typeof v === "object") ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)]))
          : (v === "〔待填〕" ? "补写文案" : v);
        const sb = JSON.parse(sbJson);
        for (const sc of sb.scenes) sc.params = fill(sc.params || {});
        const r = await fetch("/api/projects/PROJECT-E2E-W2/storyboard", {
          method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ storyboard: sb }),
        });
        return r.status;
      }, JSON.stringify(draftedSb));
      assert.equal(saved, 200, "补写后的分镜应能保存");
      await page.reload({ waitUntil: "networkidle0" });
      await page.waitForSelector("#sb-btn-first-cut");
    }

    // 首版向导：以确定性模式 stopAfter="check" 真实跑通 plan → assemble → preview → check
    await page.click("#sb-btn-first-cut");
    await page.waitForSelector("#first-cut-form");
    await page.select("#fc-stop-after", "check");
    await page.evaluate(() => {
      document.getElementById("fc-auto-draft").checked = false;
    });
    await page.click("#fc-go");
    const fcDeadline = Date.now() + 90000;
    let fcJob = null;
    while (Date.now() < fcDeadline) {
      fcJob = await page.evaluate(async () => {
        const res = await fetch("/api/jobs");
        const data = await res.json();
        return (data.jobs || []).find((j) => j.action === "first_cut" && j.projectId === "PROJECT-E2E-W2") || null;
      });
      if (fcJob && fcJob.status !== "running") break;
      await new Promise((r) => setTimeout(r, 400));
    }
    assert.ok(fcJob && (fcJob.status === "done" || fcJob.status === "done-with-warnings"),
      `first_cut 任务异常 (${fcJob?.status}): ${fcJob?.logs || ""}`);
    await page.waitForFunction(() => {
      const steps = document.querySelectorAll("#sb-pipeline-strip .pipeline-step");
      return steps.length === 7 && steps[4].classList.contains("is-done") && steps[5].classList.contains("is-done");
    });

    const w2Proj = JSON.parse(fs.readFileSync(path.join(sbx.root, "projects/PROJECT-E2E-W2/project.json"), "utf-8"));
    assert.equal(w2Proj.status, "checked", "first_cut(stopAfter=check) 完成后项目状态应推进至 checked");
    assert.ok(fs.existsSync(path.join(sbx.root, "projects/PROJECT-E2E-W2/composition/index.html")));
    assert.ok(fs.existsSync(path.join(sbx.root, "projects/PROJECT-E2E-W2/composition/timing.js")));
    assert.ok(fs.existsSync(path.join(sbx.root, "projects/PROJECT-E2E-W2/checks/hf-check.result.json")));
    assert.ok(fs.existsSync(path.join(sbx.root, "projects/PROJECT-E2E-W2/checks/tokens-lint.json")));

    if (screenshotDir) {
      await page.evaluate(() => {
        const body = document.getElementById("job-drawer-body");
        if (body && !body.hidden) document.getElementById("job-drawer-toggle")?.click();
        const mc = document.getElementById("main-canvas");
        if (mc) mc.scrollTop = 0;
        window.scrollTo(0, 0);
        const ts = document.getElementById("toast-stack");
        if (ts) ts.innerHTML = "";
      });
      await page.screenshot({ path: path.join(screenshotDir, "w2-storyboard-wizard.png"), fullPage: false });
    }

    // 7. W4 日常管理（克隆 / 标签 / 归档 / 恢复）与跨项目成本账本闭环
    const revBeforeCloneRaw = fs.readFileSync(path.join(sbx.revProj, "project.json"), "utf-8");
    await page.goto(`${url}/#projects`, { waitUntil: "networkidle0" });
    // S14-T4.2：卡片只有一个主按钮，克隆 / 改名 / 归档收在「更多」里
    const openMenu = async (pid) => {
      await page.waitForSelector(`[data-pid="${pid}"] .more-menu summary`);
      await page.evaluate((id) => { document.querySelector(`[data-pid="${id}"] .more-menu`).open = true; }, pid);
    };
    await page.waitForSelector("#proj-status-seg");
    await page.click('#proj-status-seg [data-val="approved"]');
    await openMenu("PROJECT-E2E-REV");
    await page.click('[data-clone-pid="PROJECT-E2E-REV"]');
    await page.waitForSelector("#clone-proj-form");
    await page.evaluate(() => {
      const f = document.getElementById("clone-proj-form");
      f.elements.newProjectId.value = "PROJECT-E2E-CLONE";
    });
    await page.click("#clone-submit");
    await page.waitForSelector('[data-pid="PROJECT-E2E-CLONE"]');

    const revAfterCloneRaw = fs.readFileSync(path.join(sbx.revProj, "project.json"), "utf-8");
    assert.equal(revAfterCloneRaw, revBeforeCloneRaw, "克隆后原 PROJECT-E2E-REV 必须保持 approved 且零变更");
    const clonedProj = JSON.parse(fs.readFileSync(path.join(sbx.root, "projects/PROJECT-E2E-CLONE/project.json"), "utf-8"));
    assert.equal(clonedProj.clonedFrom, "PROJECT-E2E-REV");
    assert.deepEqual(clonedProj.exports, [], "克隆副本必须剥离历史导出");
    assert.equal(clonedProj.status, "planned");

    // 编辑标签
    await openMenu("PROJECT-E2E-CLONE");
    await page.click('[data-meta-pid="PROJECT-E2E-CLONE"]');
    await page.waitForSelector("#meta-proj-form");
    await page.evaluate(() => {
      document.querySelector('#meta-proj-form input[name="tags"]').value = "W4验收";
    });
    await page.click("#meta-submit");
    await page.waitForFunction(() => {
      const card = document.querySelector('[data-pid="PROJECT-E2E-CLONE"]');
      return card && card.innerText.includes("W4验收");
    });

    // 归档 -> 归档的在「我的作品 › 已归档」-> 恢复回「进行中」
    await openMenu("PROJECT-E2E-CLONE");
    await page.click('[data-archive-pid="PROJECT-E2E-CLONE"]');
    await page.waitForFunction(() => document.body.innerText.includes("在「我的作品 › 已归档」里可以恢复"));
    await page.click('#proj-status-seg [data-val="archived"]');
    await page.waitForSelector('[data-pid="PROJECT-E2E-CLONE"]');
    const archivedCardText = await page.evaluate(() => document.querySelector('[data-pid="PROJECT-E2E-CLONE"]')?.innerText || "");
    assert.ok(archivedCardText.includes("已归档"), "已归档筛选下应展示已归档标签");
    await openMenu("PROJECT-E2E-CLONE");
    await page.click('[data-archive-pid="PROJECT-E2E-CLONE"]');
    await page.waitForFunction(() => document.body.innerText.includes("已恢复「"));
    await page.click('#proj-status-seg [data-val="active"]');
    await page.waitForSelector('[data-pid="PROJECT-E2E-CLONE"]');

    // 切到跨项目成本与运行账本
    await page.click('#proj-view-seg [data-v="analytics"]');
    await page.waitForSelector("#proj-ledger-host .ledger-kpi");
    await page.waitForFunction(() => {
      const host = document.getElementById("proj-ledger-host");
      if (!host) return false;
      const txt = host.innerText;
      return txt.includes("PROJECT-E2E-REV")
        && txt.includes("PROJECT-E2E-W2")
        && txt.includes("PROJECT-E2E-CLONE");
    });

    if (screenshotDir) {
      await page.evaluate(() => {
        const mc = document.getElementById("main-canvas");
        if (mc) mc.scrollTop = 0;
        window.scrollTo(0, 0);
        const ts = document.getElementById("toast-stack");
        if (ts) ts.innerHTML = "";
      });
      await page.screenshot({ path: path.join(screenshotDir, "w4-studio-ledger.png"), fullPage: false });
    }

    // 9. S14-J9 单镜头精修：点镜头 → 改 cue（+0.1 秒）→ 舞台带覆盖值重载 → 保存只改这个数 → 项目进入修订
    const j9Html = path.join(sbx.root, "projects/PROJECT-E2E-J9/output_video.html");
    const j9Before = fs.readFileSync(j9Html, "utf-8");
    await page.goto(`${url}/#storyboard/PROJECT-E2E-J9`, { waitUntil: "networkidle0" });
    await page.waitForSelector('#sd-script-list [data-shot="1"]', { timeout: 20000 });
    await page.waitForFunction(() => (document.querySelector("#sd-bind")?.innerText || "").includes("正在编辑 第 1 版"));
    await page.click('#sd-script-list [data-shot="1"]');
    await page.waitForSelector('[data-cue-nudge="num_in"][data-d="0.1"]:not([disabled])');
    await page.click('[data-cue-nudge="num_in"][data-d="0.1"]');
    await page.waitForFunction(() => document.querySelector('[data-cue-input="num_in"]')?.value === "2.60");
    await page.waitForFunction(() => /num_in/.test(decodeURIComponent(document.querySelector("#sd-stage iframe")?.src || "")));
    await page.waitForSelector("#sd-save:not([disabled])");
    await page.click("#sd-save");
    await page.waitForFunction(() => document.body.innerText.includes("已写回工程"));
    const j9After = fs.readFileSync(j9Html, "utf-8");
    assert.equal(j9After, j9Before.replace('"t": 2.5,', '"t": 2.6,'), "保存只应改动 num_in 的时间，其余字节不变");
    const j9Proj = JSON.parse(fs.readFileSync(path.join(sbx.root, "projects/PROJECT-E2E-J9/project.json"), "utf-8"));
    assert.equal(j9Proj.status, "revising", "改 cue 后项目应进入修订");
    await page.waitForSelector("#sd-render");

    // 10. S13-P2 导入配音：上传 → 自动 voice_prepare → 派生 voice-norm.wav，原件字节不变，徽标显示「真人配音 · 已归一」
    const vDir = path.join(sbx.root, "projects/PROJECT-E2E-VOICE/inputs");
    await page.evaluate(() => { location.hash = "#storyboard/PROJECT-E2E-VOICE"; });  // 仅改 hash；J9 舞台 iframe 会让 networkidle 等不到
    const vInput = await page.waitForSelector("#sb-audio-upload", { timeout: 20000 });
    await vInput.uploadFile(path.join(sbx.root, "e2e-voice.wav"));
    const vDeadline = Date.now() + 60000;
    while (!fs.existsSync(path.join(vDir, "voice-norm.json")) && Date.now() < vDeadline) {
      await new Promise((r) => setTimeout(r, 300));
    }
    const vMeta = JSON.parse(fs.readFileSync(path.join(vDir, "voice-norm.json"), "utf-8"));
    assert.equal(vMeta.sourceSha256, sha256File(path.join(sbx.root, "e2e-voice.wav")), "原件应保持原样，派生版按原件指纹绑定");
    assert.equal(sha256File(path.join(vDir, "voice.wav")), sha256File(path.join(sbx.root, "e2e-voice.wav")), "上传的原件不应被改写");
    assert.ok(fs.existsSync(path.join(vDir, "voice-norm.wav")), "应派生响度归一版");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.body.innerText.includes("真人配音 · 已归一"), { timeout: 20000 });
    if (screenshotDir) await page.screenshot({ path: path.join(screenshotDir, "s13-voice-import.png"), fullPage: false });

    // 测试录音用固定起止点核对浏览器逐句播放和回听顺序。
    const cueFile = path.join(vDir, "../plan/audio-timestamps.json");
    fs.writeFileSync(path.join(vDir, "script.txt"), "第 3 天交付。");
    fs.writeFileSync(cueFile, JSON.stringify({
      audioSha256: sha256File(path.join(vDir, "voice-norm.wav")),
      sentences: [{ text: "第 3 天交付。", start: 0.45, end: 0.96, tokenRange: [0, 5] }],
      contentCheck: { diffs: [{ script: "3", transcript: "4" }], diffTokenRanges: [[1, 2]] },
    }));
    const refHash = sha256File(path.join(vDir, "voice.wav"));
    fs.mkdirSync(path.join(vDir, "takes"), { recursive: true });
    fs.copyFileSync(path.join(vDir, "voice.wav"), path.join(vDir, "takes", refHash + ".wav"));
    fs.writeFileSync(path.join(vDir, "takes", refHash + ".json"), JSON.stringify({
      audioSha256: refHash, sentences: [{ text: "第 3 天交付。", start: 0.25, end: 0.85 }],
    }));
    await page.click("#sb-voice-book");
    await page.waitForSelector(".voice-line [data-clip]");
    assert.match(await page.$eval(".voice-line", (e) => e.innerText), /起点 \+200 毫秒/);
    assert.match(await page.$eval(".voice-check", (e) => e.innerText), /识别「4」/);
    await page.click(".voice-line [data-clip='1']");
    await page.waitForFunction(() => !document.querySelectorAll(".voice-track audio")[1].paused);
    await page.click(".voice-line [data-clip='0']");
    await page.waitForFunction(() => !document.querySelector(".voice-track audio").paused);
    assert.ok(await page.$$eval(".voice-track audio", (els) => els[1].paused));
    await page.waitForFunction(() => {
      const audio = document.querySelector(".voice-track audio");
      return audio.paused && audio.currentTime >= 0.96 && audio.currentTime < 1.38;
    }, { timeout: 6000 });
    await page.click("#modal-close");
    await page.click("#sb-sources");
    await page.waitForSelector(".source-row summary");
    await page.click(".source-row summary");
    await page.type(".source-row textarea", "演示稿第 2 页");
    await page.click(".source-row button");
    await page.waitForFunction(() => document.querySelector(".source-status")?.textContent === "已登记");
    await page.click("#modal-close");
    await page.click("#sb-sources");
    await page.waitForSelector(".source-row textarea");
    assert.equal(await page.$eval(".source-row textarea", (e) => e.value), "演示稿第 2 页");
    await page.click("#modal-close");

    // 11. S15-J13：横屏项目在分镜精修舞台里保持 16:9（修复前被塞进竖屏画框）
    await page.evaluate(() => { location.hash = "#storyboard/PROJECT-E2E-S15"; });
    await page.waitForSelector(".stage-frame", { timeout: 20000 });
    await page.waitForFunction(() => {
      const r = document.querySelector(".stage-frame")?.getBoundingClientRect();
      return r && r.width > 50 && r.height > 50;
    });
    const frameRatio = await page.$eval(".stage-frame", (el) => { const r = el.getBoundingClientRect(); return r.width / r.height; });
    assert.ok(Math.abs(frameRatio - 640 / 360) < 0.03, `舞台画框比例应为 16:9，实际 ${frameRatio.toFixed(3)}`);

    // 12. S15-J11：默认页面没有开发代号 / 英文命令（用户与 Agent 写的内容除外），看片页可见按钮不超过 10 个
    const termScan = async (hash, ready) => {
      await page.evaluate((h) => { location.hash = h; }, hash);
      await page.waitForFunction(ready, { timeout: 20000 });
      return page.evaluate(async () => {
        const { CODE_RE } = await import("/assets/js/words.js");
        const root = document.getElementById("main-canvas").cloneNode(true);
        root.querySelectorAll("[data-user-text], script, style").forEach((n) => n.remove());
        const side = document.querySelector(".sidebar").innerText;
        const text = `${root.innerText || root.textContent}\n${side}`;
        const m = text.match(CODE_RE);
        return m ? `${m[0]} @ …${text.slice(Math.max(0, m.index - 30), m.index + 30)}…` : "";
      });
    };
    const scanErrs = [];
    for (const [hash, ready] of [
      ["#inbox", () => document.querySelector("#creation-form #idea")],
      ["#tasks", () => document.querySelector("#tk-list")],
      ["#videos", () => document.querySelector(".vid-grid")],
      ["#watch/PROJECT-E2E-S15", () => document.querySelector("#wz-decide")],
    ]) {
      const hit = await termScan(hash, ready);
      if (hit) scanErrs.push(`${hash}: ${hit}`);
    }
    assert.deepEqual(scanErrs, [], `默认页面出现术语：${scanErrs.join("；")}`);

    const visibleBtns = await page.$$eval("#main-canvas button", (els) => els.filter((b) => {
      const r = b.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && !b.closest("details:not([open])") && !b.closest(".qc-spots");
    }).length);
    assert.ok(visibleBtns <= 10, `看片页默认可见按钮应 ≤ 10，实际 ${visibleBtns}`);
    // 检查位置随内容多少变化，不算固定操作，单独限制为默认最多 5 处
    const spotCount = await page.$$eval("#wz-qc .qc-spots li", (els) => els.filter((e) => !e.closest("details:not([open])")).length);
    assert.ok(spotCount >= 1 && spotCount <= 5, `默认列出的检查位置应为 1–5 处，实际 ${spotCount}`);

    await page.click(".qc-spots [data-listen]");
    await page.waitForFunction(()=>{const v=document.querySelector('#wz-video');return !v.paused && v.currentTime<1.5;});
    await page.waitForFunction(()=>{const v=document.querySelector('#wz-video');return v.paused && v.currentTime>=3.03 && v.currentTime<3.35;});
    console.log('QC audio seek and bounded replay passed');
    // S19：只操作沙箱里的偏好和预览，不改变正式版本。
    await page.$eval("#wz-video", (v) => { v.pause(); v.currentTime = 0.5; });
    await page.click(".wz-tools summary");
    await page.click("#wz-pref");
    await page.waitForSelector("#pref-form textarea");
    await page.type("#pref-form textarea", "片尾保留两拍");
    await page.click("#pref-form button");
    await page.waitForSelector(".pref-note");
    await page.click('.pref-note [data-action="pause"]');
    await page.waitForSelector('.pref-note [data-action="resume"]');
    await page.click("#modal-close");
    await page.click("#wz-board");
    await page.waitForSelector("#board-play");
    await page.click('[data-shot-index="1"]');
    assert.equal(await page.$eval("#board-panel input[type=range]", (e) => e.value), "60");
    await page.click("#board-art");
    await page.waitForSelector("#ad-play");
    assert.equal((await page.$$("#art-desk canvas")).length, 3);
    await page.click("[data-look=optics]");
    await page.click("#ad-mark");
    await page.select("#ad-block","pair");
    await page.type("#ad-note", "让扫描线变成下划线");
    await page.click("#ad-save");
    await page.waitForSelector("#board-play");
    assert.match(await page.$eval("#board-panel",(e)=>e.innerText), /暗房光圈/);
    await page.click("#board-art");
    assert.equal(await page.$eval("#ad-note",e=>e.value),"让扫描线变成下划线");
    assert.equal(await page.$eval("#ad-block",e=>e.value),"pair");
    await page.click("#ad-back");
    await page.waitForSelector("#board-play");
    // S21：试渲染不更改选稿，显式保存后进入连续预演。
    await page.click("#board-cuts");
    await page.waitForSelector("#cut-mode");
    await page.click("#cut-render");
    await page.waitForSelector("#cut-report video",{timeout:30000});
    assert.ok(await page.$eval("#cut-report video",v=>v.src.includes("/previews/cuts/")));
    assert.equal(await page.$$eval("#cut-report tbody tr",rows=>rows.length),3);
    await page.click("#cut-repair");
    await page.waitForSelector("#cut-report video",{timeout:45000});
    assert.ok(await page.$eval("#cut-report video",v=>v.src.includes("/previews/animatic/")));
    assert.equal(await page.$$eval("#cut-report tbody tr",rows=>rows.length),1);
    await page.click("#cut-take");
    await page.select("#cut-mode","match");
    await page.click("#cut-keep");
    await page.click("#cut-save");
    await page.waitForSelector("#board-cuts");
    await page.click("#board-cuts");
    assert.equal(await page.$eval("#cut-mode",s=>s.value),"match");
    await page.click("#cut-back");
    await page.waitForSelector("#board-play");
    await page.select("#board-panel select", "9:16");
    assert.ok(await page.$eval("#board-panel canvas", (c) => c.width < c.height));
    await page.click("#board-play");
    await page.waitForFunction(() => Number(document.querySelector("#board-panel input[type=range]").value) > 64);
    await page.click("#board-play");
    for (const kind of ["animatic", "formats"]) {
      if (kind === "formats") {
        await page.click("#wz-formats");
        await page.select("#formats-panel select", "1:1");
      }
      await page.click(".direction-export");
      await page.waitForFunction(() => document.querySelector(".direction-export")?.disabled === false, { timeout: 30000 });
      const result = await page.$eval(".direction-result", (e) => [e.querySelector("a")?.href || "", e.textContent]);
      assert.ok(result[0].includes(`/previews/${kind}/`) && result[0].endsWith(".mp4"), result[1]);
      await page.click("#modal-close");
      await page.click(kind === "animatic" ? "#wz-board" : "#wz-formats");
      await page.waitForSelector(".direction-recent a");
      assert.equal(await page.$eval(".direction-recent a", (link) => link.href), result[0]);
      await page.click("#modal-close");
    }
    // S25：仅在临时工程生成候选，手动选一镜后返回仍保留原稿。
    await page.click("#wz-board");
    await page.waitForSelector("#board-trials");
    await page.click("#board-trials");
    await page.waitForSelector("#dt-run:not([disabled])");
    await page.click("#dt-run");
    await page.waitForSelector("#dt-source",{timeout:150000});
    assert.equal(await page.$$eval(".dt-list article",a=>a.length),2);
    await page.select('[data-choice="0"]',"2");
    assert.equal(await page.$eval("#dt-source",s=>s.value),"4");
    await page.click("#dt-edit");
    await page.waitForSelector("#studio-back");
    assert.ok(await page.$eval("#lens-zoom",e=>Number(e.value)>1));
    await page.click("#studio-back");
    await page.waitForSelector("#board-play");
    assert.match(await page.$eval(".board-side",e=>e.innerText), /暗房光圈/);
    await page.click("#modal-close");
    // S22：三维试拍、放弃草稿、保存后重开，并保留原转场。
    await page.click("#wz-board");
    await page.waitForSelector("#board-cinema");
    await page.click("#board-cinema");
    await page.waitForSelector("#studio-prop");
    await page.select("#studio-prop","compass");
    await page.click("#studio-back");
    await page.waitForSelector("#board-cinema");
    assert.match(await page.$eval("#board-panel",e=>e.innerText), /暗房光圈/);
    await page.click("#board-cinema");
    await page.waitForSelector("#studio-prop");
    await page.select("#studio-prop","scale");
    await page.select("#studio-space","hall");
    await page.click("#space-fit");
    assert.equal(await page.$eval("#lens-zoom",s=>s.value),"0.93");
    await page.select("#studio-light","moon");
    await page.select("#studio-view","top");
    await page.click("#world-compare");
    assert.equal(await page.$$eval("#world-strip canvas",els=>new Set(els.map(c=>c.toDataURL())).size),3);
    await page.click('#world-strip [data-world="scroll"]');
    await page.click("#scene-add");
    await page.select("#scene-shape","ring");
    await page.select("#scene-finish","silver");
    await page.click("#lens-panel summary");
    await page.click("#lens-auto");
    await page.click("#light-auto");
    assert.equal(await page.$eval("#lens-spot",s=>s.value),"0.74");
    const lit=await page.$eval("#cinema-desk canvas",c=>c.toDataURL());
    await page.click("#light-off");
    assert.notEqual(await page.$eval("#cinema-desk canvas",c=>c.toDataURL()),lit);
    await page.click("#light-off");
    assert.equal(await page.$eval("#cinema-desk canvas",c=>c.toDataURL()),lit);
    await page.click("#lens-end");
    await page.click("#cinema-desk canvas");
    assert.match(await page.$eval("#lens-hint",el=>el.textContent),/已对焦/);
    await page.click("#studio-trial");
    await page.waitForSelector(".direction-recent button",{timeout:45000});
    assert.match(await page.$eval(".board-side",e=>e.innerText), /暗房光圈/);
    await page.waitForSelector(".direction-recent .scene-audit details");
    await page.click(".direction-recent button");
    await page.waitForSelector("#studio-prop");
    assert.deepEqual(await page.$$eval(".studio-controls select",els=>els.map(s=>s.value)),["scale","hall","moon","top","scroll"]);
    assert.ok(await page.$eval("#lens-aperture",e=>Number(e.value)>0));
    assert.equal(await page.$eval("#scene-shape",e=>e.value),"ring");
    assert.equal(await page.$eval("#scene-finish",e=>e.value),"silver");
    assert.equal(await page.$eval("#lens-contact",e=>e.value),"0.59");
    await page.click("#studio-save");
    await page.waitForSelector("#board-cinema");
    assert.match(await page.$eval(".board-side",e=>e.innerText), /三维摄影棚/);
    await page.click("#board-cuts");
    assert.equal(await page.$eval("#cut-route",s=>s.value),"cinema");
    assert.equal(await page.$eval("#cut-mode",s=>s.value),"match");
    await page.click("#cut-back");
    await page.waitForSelector("#board-cinema");
    await page.click("#board-cinema");
    await page.waitForSelector("#studio-prop");
    await page.select("#studio-shot","0");
    assert.deepEqual(await page.$$eval(".studio-controls select",els=>els.map(s=>s.value)),["scale","hall","moon","top","scroll"]);
    await page.click("#modal-close");
    await page.click("#wz-visual");
    await page.waitForSelector(".vr-plot button");
    await page.click(".vr-shots summary");
    assert.equal(await page.$$eval(".vr-shots button",buttons=>buttons.length),2);
    await page.click('.vr-shots button[data-time="2"]');
    await page.waitForFunction(()=>Math.abs(document.querySelector("#wz-video").currentTime-2)<.05);
    await page.click("#wz-visual");
    await page.waitForSelector(".vr-plot button");
    console.log("verified shot navigation passed");
    await page.click(".vr-plot button");
    await page.waitForFunction(() => document.querySelector("#wz-video").currentTime < .05);
    await page.click(".wz-tools summary");

    // 13. S15-J4：看片提意见（草稿）→ 一次交给 Agent → 复制短句；草稿不进修订指令
    const s15Fb = () => JSON.parse(fs.readFileSync(path.join(sbx.root, "projects/PROJECT-E2E-S15/review/feedback.json"), "utf-8")).items;
    await page.click(".chapter-menu summary");
    await page.type(".chapter-menu input", "数字");
    await page.click('[data-shot="1"]');
    await page.waitForFunction(() => Math.abs(document.querySelector("#wz-video").currentTime - 2) < 0.05);
    await page.click(".chapter-loop");
    await page.waitForFunction(() => !document.querySelector("#wz-video").paused);
    await page.waitForFunction(() => document.querySelector("#wz-video").currentTime > 3.3);
    await page.waitForFunction(() => {
      const v = document.querySelector("#wz-video");
      return !v.paused && v.currentTime >= 2 && v.currentTime < 2.6;
    });
    await page.click(".chapter-loop");
    await page.click("#wz-play");
    await page.click('#wz-layer');
    await page.waitForSelector('#wz-compose:not([hidden])');
    assert.ok(await page.$('.wz-pin'));
    await page.click('#wz-cancel');
    const region=await (await page.$('#wz-layer')).boundingBox();
    await page.mouse.move(region.x+region.width*.26,region.y+region.height*.25);
    await page.mouse.down();
    await page.mouse.move(region.x+region.width*.67,region.y+region.height*.55,{steps:5});
    await page.mouse.up();

    await page.waitForSelector("#wz-compose:not([hidden])");
    await page.type("#wz-text", "背景太灰，换成更深的蓝");
    await page.reload({waitUntil: "networkidle0"});
    await page.waitForSelector("#wz-compose:not([hidden])");
    assert.equal(await page.$eval("#wz-text", (n) => n.value), "背景太灰，换成更深的蓝");
    await page.click('#wz-compose button[type="submit"]');
    await page.waitForSelector("#wz-send");
    assert.equal(s15Fb()[0].draft, true, "记下的意见应先是草稿");
    assert.ok(s15Fb()[0].point && s15Fb()[0].exportVersion === "v001", "意见应带画面位置与版本");
    const originalPoint = s15Fb()[0].point;
    await page.$eval('#wz-video', video => {video.pause(); video.currentTime = 1.25;});
    await page.waitForFunction(() => !document.querySelector('#wz-video').seeking && document.querySelector('#wz-video').currentTime >= 1.24);
    await page.reload({waitUntil:'networkidle0'});
    await page.waitForSelector('#wz-resume:not([hidden])');
    await page.click('#wz-resume');
    await page.waitForFunction(() => document.querySelector('#wz-video').currentTime >= 1.24);
    await page.$eval('#wz-video', video => video.pause());
    await page.click('[data-edit-draft]');
    await page.waitForSelector('#draft-content');
    await page.$eval('#draft-content', field => { field.value = '背景太灰，换成更深的蓝，保留白字'; });
    await page.click('#note-update-save');
    await page.waitForFunction(() => document.querySelector('.wz-fb-text')?.innerText.includes('保留白字'));
    assert.deepEqual(s15Fb()[0].point, originalPoint);
    assert.equal(s15Fb()[0].draft, true);
    const draftHandoff = await page.evaluate(async () => (await (await fetch("/api/projects/PROJECT-E2E-S15/handoff")).json()));
    assert.ok(!JSON.stringify(draftHandoff).includes("背景太灰"), "草稿不应进入修订指令");
    const stale = await browser.newPage();
    await stale.goto(page.url());
    await stale.waitForSelector("#wz-send");
    await page.click("[data-locate]");
    assert.ok(await page.$('.wz-region'));
    assert.ok(Math.abs(s15Fb()[0].point.box.width-.41)<.015);
    await page.click("#wz-send");
    await page.waitForSelector("#wz-pending");
    assert.equal(await page.$("#say-text"), null);
    assert.equal(s15Fb()[0].draft, undefined, "交给 Agent 后不再是草稿");
    const sent = s15Fb();
    const [conflict] = await Promise.all([
      stale.waitForResponse((r) => r.url().endsWith("/submit-drafts")),
      stale.click("#wz-send"),
    ]);
    assert.equal(conflict.status(), 409);
    await stale.waitForFunction(() => document.querySelector("#toast-stack").textContent.includes("请刷新后核对"));
    assert.deepEqual(s15Fb(), sent, "过期窗口不能重复提交或覆盖已提交的意见");
    await stale.close();
    await page.waitForFunction(() => (document.querySelector("#wz-decide")?.innerText || "").includes("等待接手"));

    const handoffProject = { projectId: 'PROJECT-E2E-S15' };
    const recovery = opsCall('feedback.resume', handoffProject).result;
    assert.equal(recovery.ready[0].comment, '背景太灰，换成更深的蓝，保留白字');
    const activeBatch = opsCall('feedback.claim', recovery.claimArgs).result;
    assert.equal(activeBatch.claimed.length, 1, JSON.stringify(activeBatch));
    assert.equal(activeBatch.references[0].id, 'FB-001');
    await page.waitForSelector('[data-take-back]', { timeout: 14000 });
    await page.setViewport({width:390, height:844});
    await page.click('[data-take-back]');
    await page.waitForSelector('#note-update-save');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    if (process.env.AVS_SCREEN_PROOF) await page.screenshot({path: path.join(process.env.AVS_SCREEN_PROOF, 'recover-mobile.png')});
    await page.click('#note-update-save');
    await page.waitForFunction(() => !document.querySelector('[data-take-back]'));
    assert.equal(opsCall('feedback.resume',handoffProject).result.ready.length, 1);
    await page.setViewport({width:1440, height:920});
    await page.$eval('#wz-video', video => { video.pause(); video.currentTime = 1.05; });
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press('m');
    await page.waitForSelector('#wz-compose:not([hidden])');
    await page.type('#wz-text', '临时核对键盘保存');
    await page.keyboard.down('Control');
    await page.keyboard.press('Enter');
    await page.keyboard.up('Control');
    await page.waitForSelector('[data-del]');
    assert.ok(s15Fb().some(row => row.draft && row.comment.includes('键盘保存')));
    await page.click('[data-del]');
    await page.click('#del-yes');
    await page.waitForFunction(() => !document.querySelector('[data-del]'));
    assert.equal(s15Fb().length, 1);
    // 14. S15-J5：Agent 改好 → 待我处理出现「看改动」→ 并排确认「改好了」
    execFileSync(PY, [FAKE_AGENT, "--root", sbx.root, "--project", "PROJECT-E2E-S15", "--ids", "FB-001"]);
    await page.waitForSelector("#wz-to-confirm", {timeout: 14000});
    assert.ok(await page.$('#wz-jump-latest'));
    if (process.env.AVS_SCREEN_PROOF) await page.screenshot({path:path.join(process.env.AVS_SCREEN_PROOF, 'changed-desktop.png')});
    await page.click("#wz-to-confirm");
    await page.waitForSelector("#cf-ok");
    const cfText = await page.$eval("#main-canvas", (el) => el.innerText);
    assert.ok(cfText.includes("改之前 · 第 1 版") && cfText.includes("改之后 · 第 2 版") && cfText.includes("背景太灰"), cfText);
    await page.click(".impact-host button");
    await page.waitForSelector(".impact-report");
    const impact = await page.$eval(".impact-report", (e) => e.textContent);
    assert.ok(impact.includes("未检测到明显音轨变化") && impact.includes("缺少可核验的两版台词"), impact);
    await page.click("#cf-play");
    await page.waitForFunction(() => [...document.querySelectorAll(".cmp2 video")].every((v) => !v.paused && v.readyState >= 2));
    for (const side of ["a", "mute", "b"]) {
      await page.click(`[data-listen="${side}"]`);
      const muted = await page.$$eval(".cmp2 video", (pair) => pair.map((v) => v.muted));
      assert.deepEqual(muted, [side !== "a", side !== "b"]);
    }
    await page.click("#cf-reset");
    assert.ok(await page.$$eval(".cmp2 video", (pair) => pair.every((v) => v.paused)));
    // S15 自测：先退回一次——看完这一轮才提示发给 Agent；Agent 再改后「改之前」是被退回的第 2 版，并显示你补的那句话
    await page.click("#cf-no");
    await page.waitForSelector("#cf-why");
    await page.type("#cf-why", "E2E 还是偏灰");
    await page.click('#cf-form button[type="submit"]');
    await page.waitForSelector("#wz-pending");
    assert.equal(s15Fb()[0].status, "reopened");
    // S29-AC2.2：上一轮没有申报区间，沿用意见时刻；这一轮申报 0–0.9 秒，确认页应先停在 0.5 秒
    execFileSync(PY, [FAKE_AGENT, "--root", sbx.root, "--project", "PROJECT-E2E-S15", "--ids", "FB-001",
      "--change", JSON.stringify({ startSec: 0, endSec: 0.9, viewSec: 0.5, kept: "背景没动" })]);
    await page.evaluate(() => { location.hash = "#inbox"; });
    await page.waitForFunction(() => document.querySelector('[data-todo="PROJECT-E2E-S15"]')?.innerText.includes("改好了 1 处"), { timeout: 15000 });
    await page.click('[data-todo="PROJECT-E2E-S15"] [data-work]');
    await page.waitForSelector("#cf-ok");
    const cfText2 = await page.$eval("#main-canvas", (el) => el.innerText);
    assert.ok(cfText2.includes("改之前 · 第 2 版") && cfText2.includes("改之后 · 第 3 版") && cfText2.includes("E2E 还是偏灰"), cfText2);
    assert.ok(cfText2.includes("先停在 0:00.5") && cfText2.includes("Agent 说没动的地方：背景没动"), cfText2);
    const pairAt = (sec) => page.waitForFunction((want) => [...document.querySelectorAll(".cmp2 video")]
      .every((v) => v.paused && !v.seeking && Math.abs(v.currentTime - want) < 0.05), {}, sec);
    await pairAt(0.5);
    // 两版文件相同：自动对比应如实提醒没测到变化
    await page.waitForFunction(() => document.querySelector(".cf-evidence")?.textContent.includes("没有测到变化"));
    await page.click("#cf-asked");
    await pairAt(s15Fb()[0].timeSec);
    await page.click("#cf-reset");
    await pairAt(0.5);
    await page.click("#cf-play");
    await page.waitForFunction(() => { const v = document.querySelector("#cf-b"); return v.paused && v.currentTime >= 0.9 && v.currentTime < 1.4; });
    await page.click("#cf-ok");
    await page.waitForFunction(() => location.hash === "#watch/PROJECT-E2E-S15" && document.querySelector("#wz-accept"));
    assert.equal(s15Fb()[0].status, "verified");
    assert.equal(await page.$(".chapter-menu"), null, "模拟修订未带工程指纹，不能沿用首版分镜");
    await page.click(".wz-history summary");
    await page.locator(".wz-history[open] [data-locate]").click();
    await page.waitForFunction(() => document.querySelector("#wz-video")?.src.endsWith("/v001.mp4"));
    await page.waitForFunction((sec) => {
      const v = document.querySelector("#wz-video");
      return v.readyState >= 2 && !v.seeking && Math.abs(v.currentTime - sec) < 1 / 30;
    }, {}, s15Fb()[0].timeSec);
    await page.waitForSelector('.wz-region');
    const restored=await page.$eval('.wz-region',node=>[node.style.left,node.style.top,node.style.width,node.style.height].map(parseFloat));
    assert.ok(restored.every((x,i)=>Math.abs(x-[26,25,41,30][i])<1.5), '旧版定位必须还原框选坐标');
    await page.click("#wz-to-latest");
    await page.waitForSelector("#wz-accept");
    // A2 在真实情形下也要成立：两个版本 + 两处需要你判断的检查项
    const visibleBtns2 = await page.$$eval("#main-canvas button", (els) => els.filter((b) => {
      const r = b.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && !b.closest("details:not([open])") && !b.closest(".qc-spots");
    }).length);
    assert.ok(visibleBtns2 <= 10, `改过一轮后看片页可见按钮应 ≤ 10，实际 ${visibleBtns2}`);

    await page.select("#wz-ver", "v001");
    await page.waitForSelector(".chapter-menu [data-shot='1']");
    assert.match(await page.$eval(".chapter-menu [data-shot='1']", (el) => el.textContent), /数字/);
    await page.select("#wz-ver", "v003");
    await page.waitForSelector("#wz-accept");

    // S29-AC0.2/0.3：同作品、跨作品、换页面、换版本连续切换 50 次，阶段栏始终 1 条且属于当前作品，没有脚本错误
    const errorsBefore = pageErrors.length;
    const oneStrip = async (pid, where) => {
      await page.waitForFunction((id) => document.querySelector(`.stage-strip[data-project="${id}"]`), {}, pid);
      await new Promise((r) => setTimeout(r, 120)); // 等观察器和旧页面的回调跑完
      const strips = await page.$$eval(".stage-strip", (els) => els.map((x) => x.dataset.project));
      assert.deepEqual(strips, [pid], `${where} 后阶段栏应只有当前作品的 1 条`);
    };
    const S15 = "PROJECT-E2E-S15";
    const hops = [
      ["换到另一部", "PROJECT-E2E-REV", () => page.evaluate(() => { location.hash = "#watch/PROJECT-E2E-REV"; })],
      ["回到本作品", S15, () => page.evaluate(() => { location.hash = "#watch/PROJECT-E2E-S15"; })],
      ["换旧版", S15, async () => { await page.waitForSelector("#wz-ver"); await page.select("#wz-ver", "v001"); }],
      ["去需求与脚本", S15, async () => {
        await page.click('.stage-strip [data-step="brief"]');
        await page.waitForSelector(".brief-page");
      }],
      ["去分镜", S15, async () => {
        await page.click('.stage-strip [data-step="storyboard"]');
        await page.waitForFunction(() => location.hash.startsWith("#storyboard/"));
      }],
      ["回成片", S15, async () => {
        await page.click('.stage-strip [data-step="watch"]');
        await page.waitForSelector("#wz-video");
      }],
    ];
    for (let i = 0; i < 50; i += 1) {
      const [where, pid, go] = hops[i % hops.length];
      await go();
      await oneStrip(pid, `第 ${i + 1} 次（${where}）`);
    }
    assert.deepEqual(pageErrors.slice(errorsBefore), [], "切换期间不应有脚本错误");
    // 旧页面本来就停在第 3 版：先给它的播放器做记号，等换成新页面再操作
    await page.evaluate(() => {
      const old = document.querySelector("#wz-video");
      if (old) old.dataset.old = "1";
      location.hash = "#watch/PROJECT-E2E-S15?v=v003";
    });
    await page.waitForFunction(() => document.querySelector("#wz-ver")?.value === "v003" && document.querySelector("#wz-video:not([data-old])")?.readyState >= 1);
    const frameHop = await page.evaluate(async () => {
      const v = document.querySelector("#wz-video");
      const seeked = () => new Promise((r) => v.addEventListener("seeked", r, { once: true }));
      let p = seeked(); v.currentTime = 1; await p;
      p = seeked(); document.querySelector('[data-frame-step="1"]').click(); await p;
      const fwd = v.currentTime;
      p = seeked(); document.querySelector('[data-frame-step="-1"]').click(); await p;
      return { fwd, back: v.currentTime };
    });
    assert.ok(Math.abs(frameHop.fwd - 1 - 1 / 30) < 0.002 && Math.abs(frameHop.back - 1) < 0.002, `逐帧应各走 1 帧：${JSON.stringify(frameHop)}`);
    await page.waitForSelector("#wz-accept");

    // 15. S15-J7：自动检查「没问题」→ 验收（勾选看完）→ 下载面板
    await page.waitForSelector("[data-ack]");
    const ackKey = await page.$eval("[data-ack]", (el) => el.dataset.ack);
    await page.$eval("[data-ack]", (el) => el.click()); // 侧栏刚载入会重绘，坐标点击可能落在旧节点上
    await page.waitForFunction(() => (document.querySelector("#wz-qc")?.innerText || "").includes("你标了「没问题」"));
    const acks = JSON.parse(fs.readFileSync(path.join(sbx.root, "projects/PROJECT-E2E-S15/review/qc-acks.json"), "utf-8"));
    assert.ok(JSON.stringify(acks).includes(ackKey), "「没问题」应记进 qc-acks.json");
    // S16-A7：窗口宽 1024 时看片页仍是两栏，「满意，验收」不用滚动就看得到；1280 同样
    for (const [w, h] of [[1024, 768], [1280, 800]]) {
      await page.setViewport({ width: w, height: h });
      await page.evaluate(() => window.scrollTo(0, 0));
      const lay = await page.evaluate(() => {
        const cols = getComputedStyle(document.querySelector(".wz-grid")).gridTemplateColumns.split(" ").length;
        const r = document.querySelector("#wz-accept").getBoundingClientRect();
        return { cols, bottom: r.bottom, vh: innerHeight };
      });
      assert.equal(lay.cols, 2, `${w} 宽时看片页应保持两栏`);
      assert.ok(lay.bottom <= lay.vh, `${w}×${h} 下「满意，验收」应在首屏内：${JSON.stringify(lay)}`);
      if (screenshotDir) await page.screenshot({ path: path.join(screenshotDir, `s16-watch-${w}.png`), fullPage: false });
    }
    await page.setViewport({ width: 1440, height: 900 });
    // 先导出预览包占用 v003 目录。批准后必须选中同一版的新正式包。
    const preview = opsCall("project.deliver", {projectId: "PROJECT-E2E-S15", allowDraft: true});
    assert.equal(preview.result.result.metrics.draft, true);
    await page.click("#wz-accept");
    await page.waitForSelector("#ac-form");
    assert.equal(await page.$eval("#ac-submit", (el) => el.disabled), true, "未勾选看完不能验收");
    await page.click("#ac-ok");
    await page.click("#ac-submit");
    await page.waitForFunction(() => (document.querySelector(".modal-dialog")?.innerText || "").includes("下载文件"));
    const s15Proj = JSON.parse(fs.readFileSync(path.join(sbx.root, "projects/PROJECT-E2E-S15/project.json"), "utf-8"));
    assert.equal(s15Proj.status, "approved");
    assert.equal(s15Proj.approval.version, "v003");
    const dlHref = await page.$eval('.dl-list a[download$=".mp4"]', (el) => el.getAttribute("href"));
    assert.equal(dlHref, "/files/projects/PROJECT-E2E-S15/exports/v003.mp4");
    const dlText = await page.$eval(".modal-dialog", (el) => el.innerText);
    assert.ok(dlText.includes("字幕文件"), `下载面板应单列字幕文件：${dlText}`);
    await page.click("#dl-zip");
    await page.waitForSelector('.dl-list a[href$=".zip"]');
    const formal = await page.$eval('.dl-list a[href$=".zip"]', (el) => el.getAttribute("href"));
    assert.match(formal, /\/v003-d2\/PROJECT-E2E-S15-v003-d2-delivery\.zip$/);
    if (screenshotDir) await page.screenshot({ path: path.join(screenshotDir, "s15-download.png"), fullPage: false });
    await page.click("#dl-done");
    // 首页「最近完成」写的是验收的那一版
    await page.evaluate(() => { location.hash = "#inbox"; });
    await page.waitForFunction(() => [...document.querySelectorAll(".todo-card.is-done")].some((c) => c.innerText.includes("E2E 横屏看片") && c.innerText.includes("第 3 版")));

    assert.deepEqual(pageErrors, [], `页面 JS 错误: ${pageErrors.join("; ")}`);
    // 12b. 高级功能 · 工具箱独立成页（#toolbox）：侧栏有入口，界面文字不带开发代号（工具目录里的开源项目名、视频名、安装命令除外）
    await page.evaluate(() => { location.hash = "#toolbox"; });
    await page.waitForSelector(".tbx-runner", { timeout: 20000 });
    const tbx = await page.evaluate(async () => {
      const { CODE_RE } = await import("/assets/js/words.js");
      const root = document.getElementById("main-canvas").cloneNode(true);
      root.querySelectorAll(".tbx-table, select, code, script, style").forEach((n) => n.remove());
      const text = root.textContent.replace(/\s+/g, " ");
      const m = text.match(CODE_RE) || text.match(/toolbox\.run|S\d+-J\d|观望|不采用|产物/);
      return {
        nav: Boolean(document.querySelector('.nav-item[data-route="toolbox"][aria-current="page"]')),
        h: document.querySelector("#main-canvas .page-h")?.textContent || "",
        hit: m ? `${m[0]} @ …${text.slice(Math.max(0, m.index - 30), m.index + 30)}…` : "",
      };
    });
    assert.ok(tbx.nav && tbx.h === "工具箱", `工具箱应是高级功能里的独立页：${JSON.stringify(tbx)}`);
    assert.equal(tbx.hit, "", `工具箱页出现术语：${tbx.hit}`);

    assert.deepEqual(consoleErrors, [], `控制台错误: ${consoleErrors.join("; ")}`);
    // 在同一个临时工作区中验证首页建单、附件、指令和实际状态。
    await page.goto(url + '/#inbox');
    await page.waitForSelector('#idea');
    await page.type('#idea', '给小店做一条账单科普');
    await page.select('[name="firstDeliverable"]', 'storyboard');
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForSelector('#idea');
    assert.equal(await page.$eval('#idea', e => e.value), '给小店做一条账单科普');
    await page.$eval('#attachments',input=>{
      const dt=new DataTransfer();
      dt.items.add(new File(['hello'], 'lines.txt', {type:'text/plain'}));
      input.files=dt.files; input.dispatchEvent(new Event('change',{bubbles:true}));
    });
    await page.click('#creation-form button[type="submit"]');
    await page.waitForSelector('#confirm-idea');
    const createdResponse = page.waitForResponse(r=>r.url().endsWith('/api/tasks') && r.request().method()==='POST');
    await page.click('#confirm-idea .btn-primary');
    const createdTask=await (await createdResponse).json();
    assert.equal(createdTask.firstDeliverable, 'storyboard');
    await page.waitForFunction(()=>document.querySelector('#say-text') || document.querySelector('#resume-upload'));
    assert.equal(await page.$eval('#creation-status',el=>el.textContent), '');
    assert.ok((await page.$eval('#say-text',el=>el.textContent)).includes(createdTask.id));
    const stored=await page.evaluate(async id=>(await fetch('/api/tasks/'+id)).json(),createdTask.id);
    assert.equal(stored.status,'queued');
    assert.equal(stored.materials.length,1);
    await page.click('#say-ok');
    await page.waitForFunction(id=>[...document.querySelectorAll('.task-card')].some(e=>e.dataset.task===id && e.innerText.includes('等待接手')),{},createdTask.id);
    console.log(JSON.stringify({
      ok: true,
      e2e: "workbench-w4-full-passed",
      finalStatus: finalProj.status,
      w2Status: w2Proj.status,
      clonedFrom: clonedProj.clonedFrom,
      zipHref,
    }));
  } catch (err) {
    console.error("E2E_DIAG:", { pageErrors, consoleErrors, url: page ? page.url() : "" });
    throw err;
  } finally {
    await browser.close();
    proc.kill("SIGTERM");
    fs.rmSync(sbx.tmp, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
