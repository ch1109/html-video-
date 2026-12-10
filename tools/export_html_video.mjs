#!/usr/bin/env node
/**
 * 离线 HTML 单文件确定性逐帧导出器（支持 ?export=1 与 window.seekTo(sec)）。
 *
 * 用法：
 *   node tools/export_html_video.mjs --html <path> --snapshots <dir> --times 0,2.2,9.2
 *   node tools/export_html_video.mjs --html <path> --out <mp4> [--fps 30] [--duration 43.0] [--audio <wav>]
 *   加 --alpha：截图去掉页面默认底色（作品自身不能铺底），--out 输出 ProRes 4444 + yuva444p10le + PCM 音频的 .mov（S12）
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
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

  const { server, port } = await startStaticServer(rootDir);
  const executablePath = findChromeExecutable();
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

  try {
    const page = await browser.newPage();
    await page.setViewport({ width, height, deviceScaleFactor: 1 });
    const pageErrors = [];
    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
      console.error("[pageerror]", err.message);
    });

    const targetUrl = `http://127.0.0.1:${port}/${encodeURIComponent(htmlName)}?export=1`;
    await page.goto(targetUrl, { waitUntil: "load", timeout: 60000 });
    await page.waitForFunction(() => window.__ready === true, { timeout: 60000 });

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
        await page.screenshot({ path: outPath, type: "png", omitBackground: alpha });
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
      const totalFrames = Math.round(duration * fps);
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
      if (alpha) {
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
      if (args.audio) {
        ffArgs.push(...(alpha ? ["-c:a", "pcm_s16le", "-ar", "48000"] : ["-c:a", "aac", "-b:a", "192k"]), "-t", String(duration));
      } else {
        ffArgs.push("-an", "-t", String(duration));
      }
      ffArgs.push(outAbs);

      const ff = spawn("ffmpeg", ffArgs, { stdio: ["pipe", "inherit", "pipe"] });
      let ffErr = "";
      ff.stderr.on("data", (d) => { ffErr += d.toString(); });
      const ffDone = new Promise((res, rej) => {
        ff.on("close", (code) => {
          if (code === 0) res();
          else rej(new Error(`ffmpeg exited with ${code}: ${ffErr.slice(-800)}`));
        });
      });

      const t0 = Date.now();
      for (let f = 0; f < totalFrames; f++) {
        const sec = f / fps;
        await page.evaluate((s) => {
          window.seekTo(s);
          return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        }, sec);
        const shotOpts = fmt === "jpeg" ? { type: "jpeg", quality } : { type: "png", omitBackground: alpha };
        const buf = await page.screenshot(shotOpts);
        if (!ff.stdin.write(buf)) {
          await new Promise((r) => ff.stdin.once("drain", r));
        }
        if ((f + 1) % 150 === 0 || f + 1 === totalFrames) {
          const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
          console.error(`[export] ${f + 1}/${totalFrames} frames (${elapsed}s)`);
        }
      }
      ff.stdin.end();
      await ffDone;
      if (pageErrors.length) {
        throw new Error(`导出过程中发生页面脚本错误: ${pageErrors.join("; ")}`);
      }
      console.log(JSON.stringify({ mode: "video", out: outAbs, alpha, frames: totalFrames, fps, duration, elapsedMs: Date.now() - t0 }, null, 2));
      return;
    }

    console.error("请指定 --snapshots、--out 或 --check-only");
    process.exit(2);
  } finally {
    await browser.close();
    server.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
