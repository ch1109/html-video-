/** 分镜预演导出。浏览器在空白页画 Canvas，脚本和字幕均以数据传入。 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { once } from "node:events";
import { spawn, execFileSync } from "node:child_process";
import puppeteer from "puppeteer-core";
import { findChromeExecutable } from "./export_html_video.mjs";
import { drawArt, artSheet } from "../workbench/js/art-film.js";
import { createCinema, cameraSetup } from "../workbench/js/cinema.js";
import { drawBoard } from "../workbench/js/draw-board.js";

const [spec, cache] = process.argv.slice(2);
const { size, fps, engine, shots, proof, trial } = JSON.parse(fs.readFileSync(spec));
const tmp = path.dirname(spec);
const hash = (data) => crypto.createHash("sha256").update(data).digest("hex");
let browser, page, reused = 0;
async function openStage() {
  if (!browser) {
    browser = await puppeteer.launch({ executablePath: findChromeExecutable(), headless: true,
      args: ["--disable-background-networking", "--no-first-run", "--disable-sync"] });
    page = await browser.newPage();
    await page.setOfflineMode(true);
    await page.addScriptTag({ content: drawBoard.toString() + "\n" + drawArt.toString() });
    if (proof?.cinema || trial?.route==="cinema" || (!proof && !trial && shots.some(s=>s.direction?.route==="cinema"))) {
      const source=name=>fs.readFileSync(new URL("../node_modules/three/build/"+name,import.meta.url),"utf8");
      await page.addScriptTag({content:cameraSetup.toString()+"\n"+createCinema.toString()});
      await page.evaluate(async ([core,module])=>{
        const url=s=>URL.createObjectURL(new Blob([s],{type:"text/javascript"}));
        const T=await import(url(module.replaceAll("./three.core.js",url(core))));
        window.paintCinema=createCinema(T);
      },[source("three.core.js"),source("three.module.js")]);
    }
    await page.evaluate(([w,h]) => {
      window.stage = document.createElement("canvas");
      stage.width = w; stage.height = h;
    }, size);
    if(trial) await page.evaluate(t=>{
      window.trial=t;
      window.cell=document.createElement("canvas");
      [cell.width, cell.height]=t.cell;
    },trial);
  }
}
async function encode(shot, out) {
  await openStage();
  await page.evaluate((s) => { window.shot = s; }, shot);
  const proc = spawn("ffmpeg", ["-v","error","-f","image2pipe","-framerate",String(fps),"-c:v","mjpeg","-i","pipe:0",
    "-c:v","libx264","-preset","veryfast","-crf","16","-pix_fmt","yuv420p","-bf","0","-video_track_timescale",String(fps*1000), out],
    { stdio: ["pipe","ignore","inherit"] });
  const done = once(proc, "close");
  let error;
  proc.stdin.on("error", (e) => { error = e; });
  try {
    for (let n = shot.startFrame; n < shot.endFrameExclusive; n++) {
      const data = await page.evaluate((n, fps) => {
        if(window.trial){
          const g=stage.getContext("2d");
          g.fillStyle="#0b1013";g.fillRect(0,0,stage.width,stage.height);
          window.trial.lanes.forEach(({pair,label},i)=>{
            const s=pair[n>=pair[1].startFrame?1:0];
            const x=trial.horizontal?i*cell.width:0, y=trial.horizontal?0:i*(cell.height+trial.band);
            drawArt(cell,s,n,fps,trial.route);
            g.drawImage(cell,x,y);
            g.font='500 16px "PingFang SC",sans-serif';g.fillStyle="#f6e9d3";
            g.fillText(label,x+14,y+cell.height+24);
            g.fillStyle="#e59966";
            g.fillRect(x,y+cell.height,cell.width*(n-shot.startFrame+1)/(shot.endFrameExclusive-shot.startFrame),2);
          });
        } else {
        const route = window.shot.direction?.route;
        if (route && route !== "board") drawArt(stage, window.shot, n, fps, route);
        else drawBoard(stage, window.shot, n, fps);
        }
        return stage.toDataURL("image/jpeg", 0.94).split(",")[1];
      }, n, fps);
      if (error) throw error;
      if (!proc.stdin.write(Buffer.from(data, "base64"))) await once(proc.stdin, "drain");
    }
  } finally { proc.stdin.end(); }
  if ((await done)[0] !== 0) throw new Error("预演片段编码失败");
}

const files = [];
try {
  if (trial) {
    await encode(shots[0],path.join(tmp,"picture.mp4"));
  } else if (proof) {
    await openStage();
    await page.addScriptTag({content:artSheet.toString()});
    const png = proof.cinema ? await page.evaluate(([shot,n,fps])=>{
      drawArt(stage,shot,n,fps,"cinema");
      return stage.toDataURL("image/png").split(",")[1];
    },[shots[0],proof.frame,fps]) : await page.evaluate(([shot, n, fps, size, routes]) =>
      artSheet(drawArt,shot,n,fps,size,routes).toDataURL("image/png").split(",")[1],
      [shots[0],proof.frame,fps,size,proof.routes]);
    fs.writeFileSync(path.join(tmp,"sheet.png"),Buffer.from(png,"base64"));
  } else await renderVideo();
} finally { await browser?.close(); }

async function renderVideo() {
  for (const shot of shots) {
    const id = hash(JSON.stringify([engine, size, fps, shot]));
    const item = path.join(cache, id + ".mp4");
    const sig = item + ".sha256";
    if (fs.existsSync(item) && fs.existsSync(sig) && fs.lstatSync(item).isFile() && fs.lstatSync(sig).isFile()
        && hash(fs.readFileSync(item)) === fs.readFileSync(sig, "utf8")) reused++;
    else {
      const partial = path.join(tmp, id + ".mp4");
      await encode(shot, partial);
      fs.writeFileSync(partial + ".sha256", hash(fs.readFileSync(partial)));
      fs.renameSync(partial, item);
      fs.renameSync(partial + ".sha256", sig);
    }
    files.push("file '../clips/" + id + ".mp4'");
  }
  fs.writeFileSync(path.join(tmp, "shots.txt"), files.join("\n") + "\n");
  execFileSync("ffmpeg", ["-v","error","-nostdin","-f","concat","-safe","0","-i","shots.txt","-c","copy","picture.mp4"], { cwd: tmp });
  const focusPoints={};
  if(shots.some(s=>s.direction?.route==="cinema")){
    const T=await import("three");
    const camera=new T.PerspectiveCamera(37,1,.1,60);
    shots.forEach((s,i)=>{
      if(!s.studio?.lens)return;
      const a={start:s.startFrame,end:s.endFrameExclusive,landing:s.direction.landing,studio:s.studio};
      if([s.entry,s.exit].some(e=>e&&a.landing>=e.cut-e.half&&a.landing<e.cut+e.half))return;
      focusPoints[i]=cameraSetup(T,camera,...size,s.studio.view,a,null,0,a.landing).screen;
    });
  }
  console.log(JSON.stringify({ shots: shots.length, reused, rendered: shots.length - reused,focusPoints }));
}
