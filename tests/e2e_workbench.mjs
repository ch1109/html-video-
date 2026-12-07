#!/usr/bin/env node
/**
 * 工作台全栈浏览器 E2E 自动化回归（零 API 费用，基于隔离临时工作区 + fake_claude.py + 无头 Chrome）。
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
const FAKE_CLAUDE = path.join(REPO_ROOT, "tests/fixtures/fake_claude.py");

function sha256File(p) {
  return crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
}

function setupSandbox() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "wb-e2e-"));
  const root = path.join(tmp, "ws");
  fs.mkdirSync(path.join(root, "projects"), { recursive: true });
  fs.mkdirSync(path.join(root, "media/fonts"), { recursive: true });
  fs.mkdirSync(path.join(root, "media/footage"), { recursive: true });
  fs.cpSync(path.join(REPO_ROOT, "scenes/SCN-lightbox-dossier"), path.join(root, "scenes/SCN-lightbox-dossier"), { recursive: true });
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
    exports: [{ version: "v001", path: "exports/v001.mp4", sha256: v1Sha }],
    statusHistory: [{ status: "awaiting_review", at: "2026-12-07T00:00:00" }],
  }, null, 2));

  fs.writeFileSync(path.join(root, ".gitignore"), ".workbench/\n*.mp4\n");
  execFileSync("git", ["-C", root, "init", "-q"]);
  execFileSync("git", ["-C", root, "-c", "user.email=e2e@example.invalid", "-c", "user.name=e2e", "add", "-A"]);
  execFileSync("git", ["-C", root, "-c", "user.email=e2e@example.invalid", "-c", "user.name=e2e", "commit", "-qm", "init"]);

  const wrapper = path.join(tmp, "claude");
  fs.writeFileSync(wrapper, `#!/bin/sh\nexec '${PY}' '${FAKE_CLAUDE}' "$@"\n`);
  fs.chmodSync(wrapper, 0o755);

  return { tmp, root, wrapper, revProj };
}

function startWorkbench(root, wrapper) {
  return new Promise((resolve, reject) => {
    const proc = spawn(PY, [path.join(REPO_ROOT, "tools/workbench.py"), "--port", "0", "--root", root], {
      cwd: REPO_ROOT,
      env: {
        ...process.env,
        WORKBENCH_CLAUDE_BIN: wrapper,
        FAKE_CLAUDE_COPY_EXPORT: "1",
        FAKE_CLAUDE_OUTPUT_CHECK: "pass",
        FAKE_CLAUDE_ADVANCE_AWAITING: "1",
      },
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
  const { proc, url } = await startWorkbench(sbx.root, sbx.wrapper);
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

    // 1. 首页打开 + 新建项目
    await page.goto(url, { waitUntil: "networkidle0" });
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

    // 3. 审片页：视频不销毁重建验证 + 打点批注 + Agent 修订 + 并排切音轨 + 确认 + 批准
    await page.goto(`${url}/#review/PROJECT-E2E-REV`, { waitUntil: "networkidle0" });
    await page.waitForSelector("#rv-video-main");
    await page.evaluate(() => { document.querySelector("#rv-video-main").__e2eSentinel = "alive"; });

    await page.click("#rv-btn-safezone");
    await page.click('[data-rate="1.5"]');
    await page.type("#fb-comment-input", "标题卡片亮度偏暗需要提亮");
    await page.click('#fb-form button[type="submit"]');
    await page.waitForSelector('[data-fb-pick="FB-001"]');
    await page.click('[data-fb-pick="FB-001"]');

    const sentinel = await page.evaluate(() => document.querySelector("#rv-video-main")?.__e2eSentinel);
    assert.equal(sentinel, "alive", "安全区/倍速/提交批注/勾选批注绝不能重建 <video>");

    // 发起 Agent 修订
    await page.click("#fb-agent-go");
    await page.waitForSelector("#ag-go");
    await page.click("#ag-go");

    // 等待修订完成与卡片出现
    await page.waitForSelector("#rev-compare", { timeout: 25000 });
    const hasChangedFiles = await page.evaluate(() => !!document.querySelector(".rev-files"));
    assert.ok(hasChangedFiles, "修订卡片应展示改动文件列表");

    // 进入并排对照，验证默认右侧新版有声且可切换左右音轨
    await page.click("#rev-compare");
    await page.waitForSelector("#rv-video-b");
    const initMuted = await page.evaluate(() => ({
      a: document.querySelector("#rv-video-a")?.muted,
      b: document.querySelector("#rv-video-b")?.muted,
    }));
    assert.equal(initMuted.a, true);
    assert.equal(initMuted.b, false);
    await page.click('[data-cmp-audio="left"]');
    const leftMuted = await page.evaluate(() => ({
      a: document.querySelector("#rv-video-a")?.muted,
      b: document.querySelector("#rv-video-b")?.muted,
    }));
    assert.equal(leftMuted.a, false);
    assert.equal(leftMuted.b, true);

    // 确认已修好 + 批准项目
    await page.click('#rv-compare-bar-host [data-fb-set="FB-001"][data-to="verified"]');
    await page.waitForSelector("#rv-btn-approve");
    await page.click("#rv-btn-approve");
    await page.waitForSelector("#rv-approve-form");
    await page.click('#rv-approve-form button[type="submit"]');
    await page.waitForFunction(() => document.body.innerText.includes("已批准"));

    const finalProj = JSON.parse(fs.readFileSync(path.join(sbx.projDir || sbx.revProj, "project.json"), "utf-8"));
    assert.equal(finalProj.status, "approved");

    // 4. W3 审片右侧「交付与分诊」Tab：生成正式交付包 + ZIP 下载校验 + 6 类归因分布
    await page.click('#rv-side-tabs [data-tab="delivery"]');
    await page.waitForSelector("#rv-deliver-official");
    await page.waitForFunction(() => (document.getElementById("rv-triage-panel")?.innerText || "").includes("local-project"));
    await page.click("#rv-deliver-official");
    await page.waitForFunction(() => document.body.innerText.includes("下载 ZIP"));
    const zipHref = await page.evaluate(() => document.querySelector('a[download$="-delivery.zip"]')?.getAttribute("href") || "");
    assert.ok(zipHref.startsWith("/files/projects/PROJECT-E2E-REV/deliverables/"), `期望 ZIP 下载链接，实际：${zipHref}`);
    const zipOk = await page.evaluate(async (href) => (await fetch(href)).status === 200, zipHref);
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
    await page.waitForFunction(() => document.body.innerText.includes("STYLE-E2E-CAND@1.0.0"));
    const promotedText = await page.evaluate(() => document.body.innerText);
    assert.ok(promotedText.includes("STYLE-E2E-CAND@1.0.0"), "晋升后列表应展示 STYLE-E2E-CAND@1.0.0");
    assert.ok(promotedText.includes("L5 已批准 · 只读锁定"), "晋升版本应展示 L5 只读锁定状态");

    assert.deepEqual(pageErrors, [], `页面 JS 错误: ${pageErrors.join("; ")}`);
    assert.deepEqual(consoleErrors, [], `控制台错误: ${consoleErrors.join("; ")}`);
    console.log(JSON.stringify({ ok: true, e2e: "workbench-w3-full-passed", finalStatus: finalProj.status, zipHref }));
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
