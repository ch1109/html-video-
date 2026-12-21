// Measure native text with the player evaluator and browser line wrapping.
import { json } from "node:stream/consumers";
import { build } from "esbuild";
import puppeteer from "puppeteer-core";
import { findChromeExecutable } from "./export_html_video.mjs";
const { timeline, policy, fonts } = await json(process.stdin);
const compiled = await build({
  entryPoints: ["workbench/editor/composition.tsx"],
  bundle: true,
  write: false,
  format: "iife",
  globalName: "composition",
  jsx: "automatic",
  minify: true,
});
const browser = await puppeteer.launch({
  executablePath: findChromeExecutable(),
  headless: true,
  args: [
    "--disable-background-networking",
    "--host-resolver-rules=MAP * ~NOTFOUND",
  ],
});
try {
  const page = await browser.newPage();
  await page.setOfflineMode(true);
  await page.addScriptTag({ content: compiled.outputFiles[0].text });
  const results = await page.evaluate(
    async (t, policy, fonts) => {
      const failures = [],
        samples = [];
      const W = t.width,
        H = t.height;
      const hidden = new Set(t.tracks.filter((x) => x.hidden).map((x) => x.id));
      const loaded = new Map();
      for (const c of t.clips) {
        if (c.kind !== "text" || hidden.has(c.track) || !c.text || c.graphic)
          continue;
        const fail = (reason, frame = 0) =>
          failures.push({ id: c.id, frame: c.start + frame, reason });
        let font = c.font || "PingFang SC, sans-serif";
        if (
          policy.forbiddenFonts?.includes(c.fontSrc) ||
          font
            .split(",")
            .some((f) =>
              policy.forbiddenFonts?.includes(f.trim().replace(/["']/g, "")),
            )
        ) {
          fail("禁用字体");
          continue;
        }
        if (c.fontSrc) {
          if (!loaded.has(c.fontSrc)) {
            try {
              const family = "Edit" + c.id;
              const face = new FontFace(
                family,
                `url(data:application/octet-stream;base64,${fonts[c.fontSrc]})`,
              );
              document.fonts.add(await face.load());
              loaded.set(c.fontSrc, family);
            } catch {
              fail("字体不能加载");
              continue;
            }
          }
          font = loaded.get(c.fontSrc);
        }
        const el = document.createElement("div");
        el.textContent = c.text;
        Object.assign(el.style, {
          position: "absolute",
          textAlign: "center",
          lineHeight: "1.25",
          whiteSpace: "pre-wrap",
          overflowWrap: "anywhere",
          fontFamily: font,
          fontWeight: c.fontSrc ? "400" : "600",
        });
        document.body.append(el);
        const range = document.createRange();
        range.selectNodeContents(el);
        const frames = new Set([
          0,
          Math.floor(c.duration / 2),
          c.duration - 1,
          ...Object.values(c.visualRanges || {}).flat().flatMap(r => [r.start, r.end - 1]),
          ...Object.values(c.keyframes || {})
            .flat()
            .map((pt) => pt.frame),
        ]);
        for (const f of frames) {
          if (f < 0 || f >= c.duration) continue;
          const v = (k, d = 0) => composition.value(c, k, f, d);
          const w = v("width", W * 0.9);
          Object.assign(el.style, {
            width: w + "px",
            fontSize: v("fontSize", 64) + "px",
            left: W / 2 + v("x") - w / 2 + "px",
            top: H / 2 + v("y") + "px",
            transform: `translateY(-50%) rotate(${v("rotation")}deg) scale(${v("scale", 1)})`,
          });
          const r = range.getBoundingClientRect();
          samples.push({ id: c.id, frame: c.start + f });
          if (
            r.left < -0.5 ||
            r.top < -0.5 ||
            r.right > W + 0.5 ||
            r.bottom > H + 0.5
          )
            fail("文字超出画布", f);
          for (const [x, y, w, h] of policy.protectedAreas || []) {
            if (
              r.right > x * W &&
              r.left < (x + w) * W &&
              r.bottom > y * H &&
              r.top < (y + h) * H
            )
              fail("遮挡保护区", f);
          }
        }
        el.remove();
      }
      return { samples, failures };
    },
    timeline,
    policy,
    fonts,
  );
  console.log(JSON.stringify(results));
} finally {
  await browser.close();
}
