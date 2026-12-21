#!/usr/bin/env node
/**
 * 离线 HTML 单文件确定性逐帧导出器（支持 ?export=1 与 window.seekTo(sec)）。
 *
 * 用法：
 *   node tools/export_html_video.mjs --html <path> --snapshots <dir> --times 0,2.2,9.2
 *   node tools/export_html_video.mjs --html <path> --out <mp4> [--fps 30] [--duration 43.0] [--audio <wav>]
 *   加 --workers N|auto：多进程并行导出（默认 auto，S16）；每个进程逐帧走全片、只截自己的帧，与串行逐像素一致
 *   加 --lossless：输出无损 FFV1（.mkv，无音频），只供 scripts/render_equiv.py 逐像素比对
 *   加 --alpha：截图去掉页面默认底色（作品自身不能铺底），--out 输出 ProRes 4444 + yuva444p10le + PCM 音频的 .mov（S12）
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".otf": "font/otf",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
  ".wav": "audio/wav",
  ".json": "application/json; charset=utf-8",
};

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (!k.startsWith("--")) continue;
    const key = k.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith("--")) {
      args[key] = true;
    } else {
      args[key] = next;
      i++;
    }
  }
  return args;
}

export function findChromeExecutable() {
  const explicit = process.env.CHROME_PATH;
  if (explicit && fs.existsSync(explicit)) return explicit;
  const cacheDirs = [
    path.join(process.env.HOME || "", ".cache/hyperframes/chrome/chrome-headless-shell"),
    path.join(process.env.HOME || "", ".cache/puppeteer"),
  ];
  for (const base of cacheDirs) {
    if (!fs.existsSync(base)) continue;
    for (const ver of fs.readdirSync(base).sort().reverse()) {
      const verDir = path.join(base, ver);
      if (!fs.statSync(verDir).isDirectory()) continue;
      for (const plat of fs.readdirSync(verDir)) {
        for (const exe of ["chrome-headless-shell", "chrome", "Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"]) {
          const cand = path.join(verDir, plat, exe);
          if (fs.existsSync(cand)) return cand;
        }
      }
    }
  }
  const systemCandidates = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ];
  for (const c of systemCandidates) {
    if (fs.existsSync(c)) return c;
  }
  for (const cmd of ["google-chrome", "chromium", "chromium-browser"]) {
    try {
      const found = execFileSync("which", [cmd], { encoding: "utf-8" }).trim();
      if (found && fs.existsSync(found)) return found;
    } catch {
      // 忽略未安装命令
    }
  }
  throw new Error("未找到可用的 headless Chrome，请设置 CHROME_PATH");
}

function startStaticServer(rootDir) {
  const rootAbs = path.resolve(rootDir);
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
      const rel = urlPath.replace(/^\/+/, "");
      const filePath = path.resolve(rootAbs, rel);
      if (filePath !== rootAbs && !filePath.startsWith(rootAbs + path.sep)) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }
      fs.stat(filePath, (err, st) => {
        if (err || !st.isFile()) {
          res.writeHead(404);
          res.end("Not found");
          return;
        }
        const ext = path.extname(filePath).toLowerCase();
        const headers = {
          "Content-Type": MIME[ext] || "application/octet-stream",
          "Content-Length": st.size,
        };
        res.writeHead(200, headers);
        fs.createReadStream(filePath).pipe(res);
      });
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

// S16：每个工作进程约占 600 MB（headless Chrome + 页面），自动进程数不超过这个上限（T1.3 实测吞吐拐点）
export const MAX_AUTO_WORKERS = 6;

/** 自动进程数：取 CPU 核数一半、内存（按总内存的一半估，不看瞬时空闲，同一台机器结果固定）、短片帧数、上限四者最小。 */
export function autoWorkers(totalFrames, cpus = os.cpus().length, memBytes = os.totalmem() * 0.5) {
  const byCpu = Math.floor(cpus / 2);
  const byMem = Math.floor(memBytes / 2 ** 30 / 0.6);
  const byFrames = Math.ceil(totalFrames / 60);
  return Math.max(1, Math.min(byCpu, byMem, byFrames, MAX_AUTO_WORKERS));
}

function resolveWorkers(args, totalFrames) {
  const raw = args.workers !== undefined ? args.workers : process.env.AVS_RENDER_WORKERS;
  if (raw === undefined || raw === "" || raw === "auto") return autoWorkers(totalFrames);
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) {
    console.error(`--workers 须为不小于 1 的整数或 auto，收到：${raw}`);
    process.exit(2);
  }
  return Math.min(n, Math.max(1, totalFrames));
}

async function openWorker(executablePath, url, width, height, k, tagged) {
  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-background-networking",
      "--disable-sync",
      "--no-first-run",
      "--mute-audio",
      "--enable-webgl",
      "--enable-unsafe-swiftshader", // 无 GPU 时显式用 SwiftShader 软件 WebGL（Chrome 已弃用隐式回退；S8 three.js 依赖）
      "--ignore-gpu-blocklist",
      "--font-render-hinting=none",
      `--window-size=${width},${height}`,
    ],
  });
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", (err) => {
    errors.push(err.message);
    console.error(tagged ? `[pageerror][worker ${k}]` : "[pageerror]", err.message);
  });
  await page.goto(url, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction(() => window.__ready === true, { timeout: 60000 });
  return { k, browser, page, errors };
}

async function seekFrame(page, sec) {
  await page.evaluate((s) => {
    window.seekTo(s);
    return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }, sec);
}

async function run() {
  const args = parseArgs(process.argv);
  if (!args.html) {
    console.error("缺少 --html 参数");
    process.exit(2);
  }
  const htmlAbs = path.resolve(args.html);
  const rootDir = path.dirname(htmlAbs);
  const htmlName = path.basename(htmlAbs);
  const width = Number(args.width || 1080);
  const height = Number(args.height || 1920);
  const fps = Number(args.fps || 30);
  const duration = Number(args.duration || 43.0);
  const alpha = Boolean(args.alpha);
  const startFrame = Number(args['start-frame'] ?? 0);
  if (!Number.isSafeInteger(startFrame) || startFrame < 0) throw new Error('起始帧须为非负整数');
  const totalFrames = Math.round(duration * fps);
  // 只有导出视频才并行；快照与 check-only 仍用一个页面
  const K = args.out ? resolveWorkers(args, totalFrames) : 1;

  const { server, port } = await startStaticServer(rootDir);
  const executablePath = findChromeExecutable();
  const targetUrl = `http://127.0.0.1:${port}/${encodeURIComponent(htmlName)}?export=1`;
  const opened = await Promise.allSettled(
    Array.from({ length: K }, (_, k) => openWorker(executablePath, targetUrl, width, height, k, K > 1)));
  const workers = opened.filter((r) => r.status === "fulfilled").map((r) => r.value);

  try {
    const bad = opened.find((r) => r.status === "rejected");
    if (bad) throw bad.reason;
    const { page, errors: pageErrors } = workers[0];

    if (args["check-only"]) {
      if (pageErrors.length) {
        console.error(JSON.stringify({ mode: "check-only", ok: false, pageErrors }, null, 2));
        process.exitCode = 1;
        return;
      }
      console.log(JSON.stringify({ mode: "check-only", ok: true, pageErrors: [] }, null, 2));
      return;
    }

    if (args.snapshots) {
      const snapDir = path.resolve(args.snapshots);
      fs.mkdirSync(snapDir, { recursive: true });
      const times = String(args.times || "0")
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => !Number.isNaN(n));
      const files = [];
      for (let i = 0; i < times.length; i++) {
        const t = times[i];
        await page.evaluate((sec) => {
          window.seekTo(sec);
        }, t);
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const tag = String(i + 1).padStart(2, "0");
        const secTag = t.toFixed(2).replace(".", "p");
        const outPath = path.join(snapDir, `snap-${tag}-at-${secTag}s.png`);
        // S16：optimizeForSpeed 只换 PNG 压缩档位，像素与默认一致（evidence/t0-probe.md §2）
        await page.screenshot({ path: outPath, type: "png", optimizeForSpeed: true, omitBackground: alpha });
        files.push(outPath);
      }
      if (pageErrors.length) {
        throw new Error(`页面存在脚本错误: ${pageErrors.join("; ")}`);
      }
      console.log(JSON.stringify({ mode: "snapshots", count: files.length, dir: snapDir, files }, null, 2));
      return;
    }

    if (args.out) {
      const outAbs = path.resolve(args.out);
      fs.mkdirSync(path.dirname(outAbs), { recursive: true });
      const fmt = !alpha && String(args.format || "png").toLowerCase() === "jpeg" ? "jpeg" : "png";
      const quality = Number(args.quality || 95);
      const ffArgs = [
        "-y",
        "-f", "image2pipe",
        "-vcodec", fmt === "jpeg" ? "mjpeg" : "png",
        "-r", String(fps),
        "-i", "pipe:0",
      ];
      if (args.audio) {
        ffArgs.push("-i", path.resolve(args.audio));
      }
      if (args.lossless) {
        // 排查 / 比对用（scripts/render_equiv.py）：无损 FFV1，解码后就是截图原像素，不受有损编码分岔干扰
        ffArgs.push("-c:v", "ffv1", "-level", "3", "-slices", "16", "-threads", "8", "-pix_fmt", alpha ? "bgra" : "bgr0");
      } else if (alpha) {
        // ProRes 4444 带透明通道；vendor apl0 便于 Final Cut / Premiere 识别
        // 截图是 sRGB 像素：按 BT.709 矩阵转 YUV，并写明原色 bt709 / 传递 sRGB / 矩阵 bt709。
        // 不写标记时 Apple 解码（Final Cut Pro 同栈）按另一套矩阵解读，朱红 #DF3628 会变成 #F14F2A（S12-T5 实测）
        ffArgs.push(
          "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuva444p10le,"
            + "setparams=color_primaries=bt709:color_trc=iec61966-2-1:colorspace=bt709:range=tv",
          "-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le", "-vendor", "apl0");
      } else {
        // S13-B2：普通 MP4 与透明母版一致，按 BT.709 矩阵编码并写明 bt709 / sRGB 标记。
        // 原先走 ffmpeg 默认的 BT.601 矩阵且无标记，按 BT.709 解读的播放器会轻微偏色（ADR-015 §7）
        ffArgs.push(
          "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,"
            + "setparams=color_primaries=bt709:color_trc=iec61966-2-1:colorspace=bt709:range=tv",
          "-c:v", "libx264",
          "-pix_fmt", "yuv420p",
          "-crf", "17",
          "-preset", "medium",
          "-movflags", "+faststart"
        );
      }
      if (args.lossless) {
        ffArgs.push("-an");
      } else if (args.audio) {
        ffArgs.push(...(alpha ? ["-c:a", "pcm_s16le", "-ar", "48000"] : ["-c:a", "aac", "-b:a", "192k"]), "-t", String(duration));
      } else {
        ffArgs.push("-an", "-t", String(duration));
      }
      ffArgs.push(outAbs);


      const ff = spawn("ffmpeg", ffArgs, { stdio: ["pipe", "inherit", "pipe"] });
      let ffErr = "";
      ff.stderr.on("data", (d) => { ffErr += d.toString(); });
      const ffDone = new Promise((res, rej) => {
        ff.on("close", (code, signal) => {
          if (code === 0) res();
          else rej(new Error(`ffmpeg exited with ${code ?? signal}: ${ffErr.slice(-800)}`));
        });
      });
      ff.stdin.on("error", () => {}); // ffmpeg 被终止后写管道会 EPIPE，由 ffDone / failure 统一报错

      // S16 并行：帧 f 由第 f mod K 号进程截图；主进程按帧号顺序写给 ffmpeg，只编码一次。
      // 每个进程都从第 0 帧起逐帧 seekTo（不是自己的帧只走时间轴、不截图）：Chrome 对缩放 / 旋转中的图层
      // 会沿用之前画好的纹理，画面与「怎么播到这一帧」有关。S16-T1.4 实测（无损比对 780 帧）：跳着截有 434 帧
      // 与串行不同、最低 PSNR 36 dB；逐帧走只有 14 帧差 ±1 色阶（PSNR ≥ 78 dB），用时 43 s 对跳着截 21 s。
      const shotOpts = fmt === "jpeg"
        ? { type: "jpeg", quality }
        : { type: "png", optimizeForSpeed: true, omitBackground: alpha };
      const LOOKAHEAD = 4 * K; // 背压：内存里最多攒约 4K 帧
      const pending = new Map();
      let written = 0;
      let failure = null;
      let listeners = [];
      const notify = () => { const ls = listeners; listeners = []; ls.forEach((r) => r()); };
      const changed = () => new Promise((r) => listeners.push(r));
      const fail = (msg) => { if (!failure) { failure = new Error(msg); notify(); } };

      const t0 = Date.now();
      let lastReport = t0;
      console.error(`[export] 0/${totalFrames} frames (0.0s) workers=${K}`);

      const workerLoop = async (w) => {
        for (let f = 0; f < totalFrames; f++) {
          const mine = f % K === w.k;
          if (!mine && args.independent) continue;
          while (mine && !failure && f - written >= LOOKAHEAD) await changed();
          if (failure) return;
          let buf = null;
          try {
            await seekFrame(w.page, (startFrame + f) / fps);
            if (mine) buf = await w.page.screenshot(shotOpts);
          } catch (err) {
            fail(`[worker ${w.k}] frame ${f}: ${String(err && err.message || err).split("\n")[0]}`);
            return;
          }
          if (w.errors.length) {
            fail(`[worker ${w.k}] frame ${f}: 页面脚本错误 ${w.errors.join("; ")}`);
            return;
          }
          if (!mine) continue;
          pending.set(f, buf);
          notify();
        }
      };
      const writerLoop = async () => {
        while (written < totalFrames) {
          while (!failure && !pending.has(written)) await changed();
          if (failure) return;
          const buf = pending.get(written);
          pending.delete(written);
          if (!ff.stdin.write(buf)) {
            await Promise.race([new Promise((r) => ff.stdin.once("drain", r)), ffDone.catch(() => {})]);
          }
          written++;
          notify();
          const now = Date.now();
          if (now - lastReport >= 2000 || written === totalFrames) {
            lastReport = now;
            console.error(`[export] ${written}/${totalFrames} frames (${((now - t0) / 1000).toFixed(1)}s)`);
          }
        }
      };
      ffDone.catch((err) => fail(err.message));

      await Promise.all([writerLoop(), ...workers.map(workerLoop)]);
      try {
        if (failure) throw failure;
        ff.stdin.end();
        await ffDone;
      } catch (err) {
        ff.kill("SIGKILL");
        await ffDone.catch(() => {});
        fs.rmSync(outAbs, { force: true }); // 不留半成品
        throw err;
      }
      const elapsedMs = Date.now() - t0;
      console.log(JSON.stringify({
        mode: "video", out: outAbs, alpha, frames: totalFrames, fps, duration, elapsedMs,
        workers: K, framesPerSec: Number((totalFrames / Math.max(elapsedMs, 1) * 1000).toFixed(2)),
      }, null, 2));
      return;
    }

    console.error("请指定 --snapshots、--out 或 --check-only");
    process.exit(2);
  } finally {
    await Promise.all(workers.map((w) => w.browser.close().catch(() => {})));
    server.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  if (process.argv.length === 3 && process.argv[2] === '--browser-path') {
    console.log(findChromeExecutable());
  } else run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
