// Measure the player's text layer in offline Chromium at every local frame.
import { json } from "node:stream/consumers";
import { build } from "esbuild";
import puppeteer from "puppeteer-core";
import { findChromeExecutable } from "./export_html_video.mjs";
const { timeline, policy, fonts } = await json(process.stdin);
const compiled = await build({
  stdin: { resolveDir: process.cwd(), loader: "tsx", contents: `
    import { createRoot } from 'react-dom/client';
    import { flushSync } from 'react-dom';
    import { LayerFrame } from './workbench/editor/composition';
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    export function draw(t,c,f) {
      const tr = t.tracks.find(track => track.id === c.track);
      flushSync(() => root.render(<LayerFrame key={c.id} c={c} tr={tr} p={{timeline:t}}
        config={t} f={f} fontsLoaded />));
      return host.firstElementChild.firstElementChild;
    }` },
  bundle: true, write: false, format: "iife", globalName: "composition", jsx: "automatic", minify: true,
});
const browser = await puppeteer.launch({
  executablePath: findChromeExecutable(), headless: true,
  args: ["--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND"],
});
try {
  const page = await browser.newPage();
  await page.setOfflineMode(true);
  await page.setViewport({width:timeline.width,height:timeline.height});
  await page.addScriptTag({ content: compiled.outputFiles[0].text });
  const results = await page.evaluate(async (t, policy, fonts) => {
    const failures = [], samples = [], measured = Object.create(null);
    const {width: W, height: H} = t;
    for (const c of t.clips) {
      const last = new Map();
      function fail(reason, frame, end = frame + 1) {
        const previous = last.get(reason);
        if (previous?.end === frame) previous.end = end;
        else {
          const issue = {id:c.id, track:c.track, frame, end, reason};
          last.set(reason, issue);
          failures.push(issue);
        }
      }
      const font = c.font || "PingFang SC, sans-serif";
      if (policy.forbiddenFonts?.includes(c.fontSrc) || font.split(",").some(
        f => policy.forbiddenFonts?.includes(f.trim().replace(/["']/g, "")))) {
        fail("禁用字体", c.start, c.start+c.duration);
        continue;
      }
      if (c.fontSrc) {
        try {
          const face = new FontFace("Edit"+c.id, `url(data:application/octet-stream;base64,${fonts[c.fontSrc]})`);
          document.fonts.add(await face.load());
        } catch {
          fail("字体不能加载", c.start, c.start+c.duration);
          continue;
        }
      }
      measured[c.id] = 0;
      const range = document.createRange();
      for (let f=0; f<c.duration; f++) {
        const frame = c.start+f;
        const layer = composition.draw(t, {offset:0,...c}, f);
        const text = c.graphic ? layer.querySelector('svg text') : layer.firstElementChild;
        if (!text) continue;
        measured[c.id]++;
        if (!f || f === c.duration-1) samples.push({id:c.id,frame});
        if (Number(layer.style.opacity) === 0) continue;
        const rects = [];
        if (c.graphic) rects.push(text.getBoundingClientRect());
        else if (c.titleStyle === "cascade") {
          for (const span of text.children) {
            if (span.style.opacity !== "0") rects.push(span.getBoundingClientRect());
          }
        } else {
          range.selectNodeContents(text);
          rects.push(...range.getClientRects());
        }
        const visible = rects.filter(r => r.width && r.height);
        if (visible.some(r => r.left < -0.5 || r.top < -0.5 || r.right > W+0.5 || r.bottom > H+0.5))
          fail("文字超出画布",frame);
        if (visible.some(r => policy.protectedAreas?.some(([x,y,w,h]) =>
          r.right > x*W && r.left < (x+w)*W && r.bottom > y*H && r.top < (y+h)*H)))
          fail("遮挡保护区",frame);
      }
    }
    return { samples, failures, measured };
  }, timeline, policy, fonts);
  console.log(JSON.stringify(results));
} finally {
  await browser.close();
}
