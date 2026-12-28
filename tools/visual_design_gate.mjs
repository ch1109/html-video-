#!/usr/bin/env node
/**
 * AI Video Studio · 视觉与样式设计系统 CI 门禁（零新外部依赖）
 *
 * 固化全站审计与重构沉淀的 5 条静态设计系统红线 + 实机无头浏览器视觉/无障碍/溢出防回归能力。
 *
 * 用法：
 *   node tools/visual_design_gate.mjs --static
 *   node tools/visual_design_gate.mjs --live [--base=http://127.0.0.1:PORT] [--snapshots=DIR]
 *   node tools/visual_design_gate.mjs --all  [--base=http://127.0.0.1:PORT] [--snapshots=DIR]
 */
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { findChromeExecutable } from "./export_html_video.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const WORKBENCH_DIR = path.join(ROOT, "workbench");

/** 教具隔离区样式表（红线 2/3 自动豁免，仍参与红线 4 语法均衡检查） */
const DEMO_SANDBOX_REL = "workbench/styles/isolated/demo-sandbox.css";

/** 需要验证加载生效的三套本地开源可变字体 */
const REQUIRED_VARIABLE_FONTS = ["Inter", "Noto Sans SC", "JetBrains Mono"];

/**
 * 合法的运行时 JS 动态注入 CSS 自定义属性白名单。
 * 这些变量由前端模板或 `element.style.setProperty(...)` 在运行期按数据动态写入，
 * 不在静态样式表中声明，因此红线 3 予以显式白名单放行。
 */
const RUNTIME_INJECTED_CSS_VARS = new Set([
  // ---- 通用动态布局与交互几何变量 ----
  "--x",      // 运行时水平坐标偏移
  "--y",      // 运行时垂直坐标偏移
  "--pct",    // 运行时百分比进度
  "--cols",   // 网格动态列数（look-detail-v2.js）
  "--w",      // 运行时动态宽度
  "--h",      // 运行时动态高度
  "--pos",    // 运行时标尺/滑块位置
  "--after",  // 前后对比右图裁剪比例
  "--accent", // 运行时动态主题强调色
  "--bg",     // 运行时动态背景色
  "--fg",     // 运行时动态前景色

  // ---- 本仓已核实由 JS 运行时注入的动态变量 ----
  "--ar",       // 媒体与审片舞台真实画幅比（watch.js / look-media.js / look-stage.js）
  "--n",        // 对比分栏/镜头面板动态数量（looks.js / look-media.js / look-catalog.js / look-cuts.js / look-choose.js）
  "--still",    // 静帧封面预览背景图 URL（look-open.js）
  "--c",        // 风格色卡动态颜色值（look-detail.js）
  "--span",     // 画廊卡片网格跨列数（look-atlas.js / look-browse.js）
  "--split",    // 调色/效果前后对比滑块百分比（look-v2-stage.js / look-views/grade.js）
  "--t",        // 剪辑节拍/声画时间点进度（look-views/cut.js / look-views/sound.js）
  "--tx",       // 主题扩散过渡圆心 X 坐标（look-views/interact.js）
  "--ty",       // 主题扩散过渡圆心 Y 坐标（look-views/interact.js）
  "--sd-p",     // 滚动驱动演示进度值（look-views/interact.js）
  "--mx",       // 光标聚光 X 百分比坐标（look-views/interact.js）
  "--my",       // 光标聚光 Y 百分比坐标（look-views/interact.js）
  "--hf-near",  // 悬停邻近权重（look-views/interact.js）
  "--hf-dist",  // 悬停邻近距离（look-views/interact.js）
  "--r",        // 研究室原片画布宽高比（research-focus.js）
  "--fw",       // 预览舞台画面宽度像素（stage.js）
  "--fh",       // 预览舞台画面高度像素（stage.js）
]);

/** 淘汰的旧森林绿主按钮历史补丁色值（不误伤合法语义绿 --status-success: #1E5643） */
const FORBIDDEN_LEGACY_GREENS_RE =
  /#(?:214f40|1d4638|174736|103b30|245448|245543|24604f|294237|37745d)\b/gi;

function relPath(absPath) {
  return path.relative(ROOT, absPath).split(path.sep).join("/");
}

function walkFiles(dir, predicate) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, predicate));
    } else if (predicate(full)) {
      results.push(full);
    }
  }
  return results.sort();
}

function lineNumberAt(text, offset) {
  let line = 1;
  for (let i = 0; i < offset && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
}

function getLineText(text, lineNum) {
  const lines = text.split("\n");
  return (lines[lineNum - 1] || "").trim();
}

/** 列出全部生产 CSS 文件（自动排除历史原型沙盒 workbench/prototypes/） */
function discoverProductionCss() {
  return walkFiles(WORKBENCH_DIR, (full) => {
    const rel = relPath(full);
    return rel.endsWith(".css") && !rel.startsWith("workbench/prototypes/");
  });
}

/**
 * 逐字符扫描 CSS：
 * 1) 剥离注释内容并保留原始换行符，确保行号精确对应；
 * 2) 同步校验块注释 /* *\/ 与花括号 {} 均衡状态（忽略字符串字面量内部字符）。
 */
function scanCssSyntaxAndStripComments(source) {
  const out = [];
  const syntaxErrors = [];
  const braceStack = [];
  let inString = null;
  let inComment = false;
  let commentStartLine = 0;
  let line = 1;

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1];

    if (inComment) {
      if (ch === "*" && next === "/") {
        inComment = false;
        out.push(" ", " ");
        i++;
      } else if (ch === "\n") {
        line++;
        out.push("\n");
      } else {
        out.push(" ");
      }
      continue;
    }

    if (inString) {
      out.push(ch);
      if (ch === "\\" && i + 1 < source.length) {
        i++;
        if (source[i] === "\n") line++;
        out.push(source[i]);
        continue;
      }
      if (ch === inString) {
        inString = null;
      } else if (ch === "\n") {
        line++;
      }
      continue;
    }

    if (ch === "/" && next === "*") {
      inComment = true;
      commentStartLine = line;
      out.push(" ", " ");
      i++;
      continue;
    }

    if (ch === "*" && next === "/") {
      syntaxErrors.push({ line, message: "发现孤立的注释闭合符 `*/`（缺少对应的 `/*`）" });
      out.push(" ", " ");
      i++;
      continue;
    }

    if (ch === '"' || ch === "'") {
      inString = ch;
      out.push(ch);
      continue;
    }

    if (ch === "{") {
      braceStack.push(line);
    } else if (ch === "}") {
      if (braceStack.length === 0) {
        syntaxErrors.push({ line, message: "花括号不均衡：多余的闭合 `}`" });
      } else {
        braceStack.pop();
      }
    } else if (ch === "\n") {
      line++;
    }

    out.push(ch);
  }

  if (inComment) {
    syntaxErrors.push({ line: commentStartLine, message: "块注释 `/*` 未闭合" });
  }
  for (const openLine of braceStack) {
    syntaxErrors.push({ line: openLine, message: "花括号不均衡：未闭合的 `{`" });
  }

  return { stripped: out.join(""), syntaxErrors };
}

/** 掩蔽 @font-face { ... } 代码块（保留换行符），避免误报 font-weight: 100 900 范围声明 */
function maskFontFaceBlocks(strippedCss) {
  return strippedCss.replace(/@font-face\s*\{[^}]*\}/gi, (match) =>
    match.replace(/[^\n]/g, " ")
  );
}

// ============================================================================
// 静态门禁：5 大设计系统红线检查
// ============================================================================

/** 红线 1：扫描 workbench/js/**\/*.js，拦截纯静态硬编码 style="..." */
function checkRedline1StaticInlineStyles() {
  const jsDir = path.join(WORKBENCH_DIR, "js");
  const jsFiles = walkFiles(jsDir, (full) => full.endsWith(".js"));
  const violations = [];

  // 匹配 HTML 属性 style="..." 或 style='...'，排除 data-*-style="..." 与 [style="..."] 选择器
  const styleAttrRe = /(?<![a-zA-Z0-9_[\]-])style\s*=\s*(?:"([^"\n]*)"|'([^'\n]*)')/g;

  for (const file of jsFiles) {
    const raw = fs.readFileSync(file, "utf8");
    const rel = relPath(file);
    const lines = raw.split("\n");

    for (let idx = 0; idx < lines.length; idx++) {
      const lineText = lines[idx];
      const trimmed = lineText.trim();
      // 跳过纯注释行
      if (trimmed.startsWith("//") || trimmed.startsWith("/*") || trimmed.startsWith("*")) {
        continue;
      }

      styleAttrRe.lastIndex = 0;
      let m;
      while ((m = styleAttrRe.exec(lineText)) !== null) {
        // 跳过行内注释 `//` 之后的说明文字（排除 http:// 等 URL）
        const prefix = lineText.slice(0, m.index);
        if (/(^|[^:])\/\//.test(prefix)) continue;

        const val = m[1] ?? m[2] ?? "";
        // 合法运行时动态绑定：含模板插值 `${...}` 或显式字符串拼接
        if (val.includes("${")) continue;
        if (/['"`]\s*\+|\+\s*['"`]/.test(val)) continue;
        // 若紧跟 `+` 说明是 `'style="' + expr` 形式拼接
        const after = lineText.slice(m.index + m[0].length).trimStart();
        if (val === "" && after.startsWith("+")) continue;

        violations.push({
          file: rel,
          line: idx + 1,
          detail: `检测到纯静态硬编码内联样式 \`${m[0]}\`，请迁移至 CSS 类`,
          snippet: trimmed.slice(0, 120),
        });
      }
    }
  }

  return {
    id: 1,
    name: "红线 1 · JS 零纯静态内联样式",
    scanned: `${jsFiles.length} 份 JS`,
    violations,
  };
}

/** 红线 2：扫描全部业务 CSS（豁免 demo-sandbox.css 与注释），拦截禁用色与违禁范式 */
function checkRedline2ForbiddenCss(cssCache) {
  const violations = [];
  let scannedCount = 0;

  const rules = [
    {
      label: "赛博荧光薄荷青 #58E1CB",
      re: /#58e1cb\b/gi,
      sourceKey: "stripped",
    },
    {
      label: "暴力全站翻黑选择器 body:has(.main-canvas > .lk)",
      re: /body\s*:has\(\s*\.main-canvas\s*>\s*\.lk\b[^)]*\)/gi,
      sourceKey: "stripped",
    },
    {
      label: "淘汰旧森林绿主按钮色值",
      re: FORBIDDEN_LEGACY_GREENS_RE,
      sourceKey: "stripped",
    },
    {
      label: "非法粗钝/残缺字重 font-weight: 650|800|900",
      re: /font-weight\s*:\s*(650|800|900)\b/gi,
      sourceKey: "noFontFace",
    },
    {
      label: "半像素怪胎字号（font-size: *.5px）",
      re: /font-size\s*:\s*(\d+\.5px)\b/gi,
      sourceKey: "stripped",
    },
  ];

  for (const item of cssCache) {
    if (item.rel === DEMO_SANDBOX_REL) continue;
    scannedCount++;

    for (const rule of rules) {
      const target = item[rule.sourceKey];
      rule.re.lastIndex = 0;
      let m;
      while ((m = rule.re.exec(target)) !== null) {
        const line = lineNumberAt(target, m.index);
        violations.push({
          file: item.rel,
          line,
          detail: `${rule.label}：命中 \`${m[0].trim()}\``,
          snippet: getLineText(item.raw, line).slice(0, 120),
        });
      }
    }
  }

  return {
    id: 2,
    name: "红线 2 · 禁用色与违禁范式清零",
    scanned: `${scannedCount} 份业务 CSS（已豁免 demo-sandbox.css）`,
    violations,
  };
}

/** 红线 3：汇总全站生产 CSS 自定义属性，拦截业务 CSS 中未定义的 var(--xxx) 断链 */
function checkRedline3CssVariables(cssCache) {
  const definedVars = new Set();
  const defRe = /(?<![a-zA-Z0-9_-])(--[a-zA-Z0-9_-]+)\s*:/g;

  for (const item of cssCache) {
    defRe.lastIndex = 0;
    let m;
    while ((m = defRe.exec(item.stripped)) !== null) {
      definedVars.add(m[1]);
    }
  }

  const violations = [];
  let scannedCount = 0;
  let totalRefs = 0;
  const varUseRe = /var\(\s*(--[a-zA-Z0-9_-]+)\s*(,)?/g;

  for (const item of cssCache) {
    if (item.rel === DEMO_SANDBOX_REL) continue;
    scannedCount++;

    varUseRe.lastIndex = 0;
    let m;
    while ((m = varUseRe.exec(item.stripped)) !== null) {
      totalRefs++;
      const varName = m[1];
      const hasFallback = Boolean(m[2]);
      if (definedVars.has(varName) || RUNTIME_INJECTED_CSS_VARS.has(varName)) {
        continue;
      }
      const line = lineNumberAt(item.stripped, m.index);
      violations.push({
        file: item.rel,
        line,
        detail: `未定义 CSS 变量断链 \`var(${varName}${hasFallback ? ", ..." : ""})\`（全站样式表未声明且不在运行时动态白名单内）`,
        snippet: getLineText(item.raw, line).slice(0, 120),
      });
    }
  }

  return {
    id: 3,
    name: "红线 3 · 零未定义 CSS 变量断链",
    scanned: `${scannedCount} 份业务 CSS（已索引 ${definedVars.size} 个声明变量、校验 ${totalRefs} 处引用）`,
    violations,
  };
}

/** 红线 4：全部生产 CSS 语法均衡（{} / /* *\/）与 workbench/icons.svg 合法性 */
function checkRedline4SyntaxAndIcons(cssCache) {
  const violations = [];

  for (const item of cssCache) {
    for (const err of item.syntaxErrors) {
      violations.push({
        file: item.rel,
        line: err.line,
        detail: err.message,
        snippet: getLineText(item.raw, err.line).slice(0, 120),
      });
    }
  }

  // 校验 workbench/icons.svg
  const iconsAbs = path.join(WORKBENCH_DIR, "icons.svg");
  const iconsRel = relPath(iconsAbs);
  let symbolCount = 0;

  if (!fs.existsSync(iconsAbs)) {
    violations.push({
      file: iconsRel,
      line: 1,
      detail: "缺少全站图标库文件 workbench/icons.svg",
      snippet: "",
    });
  } else {
    const rawSvg = fs.readFileSync(iconsAbs, "utf8");
    // 检查注释是否未闭合
    const openComments = (rawSvg.match(/<!--/g) || []).length;
    const closeComments = (rawSvg.match(/-->/g) || []).length;
    if (openComments !== closeComments) {
      violations.push({
        file: iconsRel,
        line: 1,
        detail: `SVG 注释不均衡：\`<!--\`(${openComments}) 与 \`-->\`(${closeComments}) 数量不一致`,
        snippet: "",
      });
    }

    // 保留换行剥离 XML 注释与声明，再进行标签栈闭合校验
    const cleanSvg = rawSvg
      .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, " "))
      .replace(/<\?[\s\S]*?\?>/g, (m) => m.replace(/[^\n]/g, " "));

    const tagStack = [];
    const symbolIds = new Set();
    let hasRootSvg = false;
    const tagRe = /<(\/)?([a-zA-Z][\w:-]*)((?:\s+[^<>]*?)?)(\/?)>/g;

    let m;
    while ((m = tagRe.exec(cleanSvg)) !== null) {
      const isClose = Boolean(m[1]);
      const tagName = m[2];
      const attrs = m[3] || "";
      const isSelfClose = Boolean(m[4]);
      const line = lineNumberAt(cleanSvg, m.index);

      if (!isClose) {
        if (tagName === "svg" && tagStack.length === 0) hasRootSvg = true;
        if (tagName === "symbol") {
          symbolCount++;
          const idMatch = /\bid\s*=\s*(?:"([^"]+)"|'([^']+)')/.exec(attrs);
          const id = idMatch ? (idMatch[1] ?? idMatch[2]) : "";
          if (!id) {
            violations.push({
              file: iconsRel,
              line,
              detail: "`<symbol>` 缺少非空 `id` 属性",
              snippet: getLineText(rawSvg, line).slice(0, 120),
            });
          } else if (symbolIds.has(id)) {
            violations.push({
              file: iconsRel,
              line,
              detail: `发现重复的图标符号 ID：\`#${id}\``,
              snippet: getLineText(rawSvg, line).slice(0, 120),
            });
          } else {
            symbolIds.add(id);
          }
          if (!/\bviewBox\s*=/.test(attrs)) {
            violations.push({
              file: iconsRel,
              line,
              detail: `图标符号 \`#${id || "?"}\` 缺少 \`viewBox\` 属性`,
              snippet: getLineText(rawSvg, line).slice(0, 120),
            });
          }
        }
        if (!isSelfClose) {
          tagStack.push({ tagName, line });
        }
      } else {
        if (tagStack.length === 0) {
          violations.push({
            file: iconsRel,
            line,
            detail: `XML 闭合错位：多余的结束标签 \`</${tagName}>\``,
            snippet: getLineText(rawSvg, line).slice(0, 120),
          });
        } else {
          const top = tagStack.pop();
          if (top.tagName !== tagName) {
            violations.push({
              file: iconsRel,
              line,
              detail: `XML 闭合错位：期望 \`</${top.tagName}>\`（开启于第 ${top.line} 行），实际遇到 \`</${tagName}>\``,
              snippet: getLineText(rawSvg, line).slice(0, 120),
            });
          }
        }
      }
    }

    for (const unclosed of tagStack) {
      violations.push({
        file: iconsRel,
        line: unclosed.line,
        detail: `XML 标签未闭合：\`<${unclosed.tagName}>\``,
        snippet: getLineText(rawSvg, unclosed.line).slice(0, 120),
      });
    }
    if (!hasRootSvg) {
      violations.push({
        file: iconsRel,
        line: 1,
        detail: "icons.svg 缺少有效的根级 `<svg>` 元素",
        snippet: "",
      });
    }
    if (symbolCount === 0) {
      violations.push({
        file: iconsRel,
        line: 1,
        detail: "icons.svg 未包含任何 `<symbol>` 图标定义",
        snippet: "",
      });
    }
  }

  return {
    id: 4,
    name: "红线 4 · CSS 语法均衡 & SVG 图标合法性",
    scanned: `${cssCache.length} 份生产 CSS + icons.svg（${symbolCount} 枚图标）`,
    violations,
  };
}

/**
 * 红线 5：扫描 workbench/editor/*.tsx，拦截非语义可点击 <div ... onClick=
 * 使用括号配平扫描 JSX 开标签，彻底规避属性中箭头函数 `=>` 干扰标签边界识别。
 */
function checkRedline5EditorSemanticDom() {
  const editorDir = path.join(WORKBENCH_DIR, "editor");
  const tsxFiles = walkFiles(editorDir, (full) => full.endsWith(".tsx"));
  const violations = [];

  for (const file of tsxFiles) {
    const raw = fs.readFileSync(file, "utf8");
    const rel = relPath(file);
    const len = raw.length;
    let i = 0;

    while (i < len) {
      // 跳过行注释
      if (raw[i] === "/" && raw[i + 1] === "/") {
        while (i < len && raw[i] !== "\n") i++;
        continue;
      }
      // 跳过块注释
      if (raw[i] === "/" && raw[i + 1] === "*") {
        i += 2;
        while (i < len && !(raw[i] === "*" && raw[i + 1] === "/")) i++;
        i += 2;
        continue;
      }

      // 定位 JSX `<div` 开标签起始
      if (
        raw[i] === "<" &&
        raw.slice(i + 1, i + 4) === "div" &&
        /[\s/>]/.test(raw[i + 4] || "")
      ) {
        const tagStart = i;
        let j = i + 4;
        let braceDepth = 0;
        let quote = null;
        let hasTopLevelOnClick = false;
        let onClickPos = -1;

        while (j < len) {
          const ch = raw[j];
          const next = raw[j + 1];

          if (quote) {
            if (ch === "\\" && quote !== "`") {
              j += 2;
              continue;
            }
            if (ch === "\\" && quote === "`") {
              j += 2;
              continue;
            }
            if (ch === quote) quote = null;
            j++;
            continue;
          }

          if (ch === "/" && next === "/") {
            while (j < len && raw[j] !== "\n") j++;
            continue;
          }
          if (ch === "/" && next === "*") {
            j += 2;
            while (j < len && !(raw[j] === "*" && raw[j + 1] === "/")) j++;
            j += 2;
            continue;
          }

          if (ch === '"' || ch === "'" || ch === "`") {
            quote = ch;
            j++;
            continue;
          }

          if (ch === "{") {
            braceDepth++;
            j++;
            continue;
          }
          if (ch === "}") {
            if (braceDepth > 0) braceDepth--;
            j++;
            continue;
          }

          if (braceDepth === 0) {
            if (ch === ">") {
              j++;
              break;
            }
            if (
              !hasTopLevelOnClick &&
              raw.startsWith("onClick", j) &&
              !/[a-zA-Z0-9_$]/.test(raw[j - 1] || "") &&
              /^\s*=/.test(raw.slice(j + 7, j + 16))
            ) {
              hasTopLevelOnClick = true;
              onClickPos = j;
            }
          }
          j++;
        }

        if (hasTopLevelOnClick) {
          const line = lineNumberAt(raw, onClickPos >= 0 ? onClickPos : tagStart);
          violations.push({
            file: rel,
            line,
            detail: "拦截非语义可点击 `<div ... onClick=>`，请升级为原生 `<button>` 或 `<dialog>`",
            snippet: getLineText(raw, line).slice(0, 120),
          });
        }

        i = j;
        continue;
      }

      i++;
    }
  }

  return {
    id: 5,
    name: "红线 5 · 剪辑台语义化 DOM 门禁",
    scanned: `${tsxFiles.length} 份 TSX`,
    violations,
  };
}

function runStaticGate() {
  const t0 = Date.now();
  const cssFiles = discoverProductionCss();
  const cssCache = cssFiles.map((full) => {
    const raw = fs.readFileSync(full, "utf8");
    const { stripped, syntaxErrors } = scanCssSyntaxAndStripComments(raw);
    return {
      full,
      rel: relPath(full),
      raw,
      stripped,
      noFontFace: maskFontFaceBlocks(stripped),
      syntaxErrors,
    };
  });

  const checks = [
    checkRedline1StaticInlineStyles(),
    checkRedline2ForbiddenCss(cssCache),
    checkRedline3CssVariables(cssCache),
    checkRedline4SyntaxAndIcons(cssCache),
    checkRedline5EditorSemanticDom(),
  ];

  console.log("\n=== AI Video Studio · 视觉与样式静态红线门禁 (--static) ===");
  let totalViolations = 0;

  for (const c of checks) {
    const count = c.violations.length;
    totalViolations += count;
    const status = count === 0 ? "PASS" : "FAIL";
    console.log(`[${status}] ${c.name}  (${c.scanned} | 违规: ${count})`);
    if (count > 0) {
      const limit = 30;
      for (const v of c.violations.slice(0, limit)) {
        console.log(`       - ${v.file}:${v.line}  ${v.detail}`);
        if (v.snippet) console.log(`         > ${v.snippet}`);
      }
      if (count > limit) {
        console.log(`       ... 其余 ${count - limit} 处同类违规已省略`);
      }
    }
  }

  const elapsed = Date.now() - t0;
  const passedCount = checks.filter((c) => c.violations.length === 0).length;
  console.log(
    `\n静态门禁结论：${passedCount}/${checks.length} 条红线通过，共 ${totalViolations} 处违规（耗时 ${elapsed}ms）。`
  );
  return totalViolations === 0;
}

// ============================================================================
// 实机门禁：无头浏览器视觉、字体、溢出与 WCAG 2.1 AA 无障碍防回归 (--live)
// ============================================================================

function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServerReady(baseUrl, childProc, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (childProc.exitCode !== null) {
      throw new Error(`本地工作台服务提前退出（exit=${childProc.exitCode}）`);
    }
    try {
      const res = await fetch(`${baseUrl}/api/projects`);
      if (res.ok) return;
    } catch {
      // 服务尚未监听，继续轮询
    }
    await wait(150);
  }
  throw new Error(`等待本地工作台服务就绪超时（${timeoutMs}ms）：${baseUrl}`);
}

async function stopChildProcess(child) {
  if (!child || child.exitCode !== null) return;
  try {
    child.kill("SIGTERM");
  } catch {
    return;
  }
  const deadline = Date.now() + 3500;
  while (child.exitCode === null && Date.now() < deadline) {
    await wait(80);
  }
  if (child.exitCode === null) {
    try {
      child.kill("SIGKILL");
    } catch {
      // 进程已退出
    }
    await wait(100);
  }
}

async function startTempWorkbenchServer() {
  const port = await findFreePort();
  const venvPy = path.join(ROOT, ".venv", "bin", "python");
  const pythonBin = fs.existsSync(venvPy) ? venvPy : "python3";
  const baseUrl = `http://127.0.0.1:${port}`;
  let stderrBuf = "";

  const child = spawn(
    pythonBin,
    ["tools/workbench.py", "--host", "127.0.0.1", "--port", String(port)],
    {
      cwd: ROOT,
      stdio: ["ignore", "pipe", "pipe"],
    }
  );
  child.stderr.on("data", (chunk) => {
    stderrBuf += chunk.toString("utf8");
    if (stderrBuf.length > 4000) stderrBuf = stderrBuf.slice(-4000);
  });

  try {
    await waitForServerReady(baseUrl, child);
  } catch (err) {
    await stopChildProcess(child);
    throw new Error(`${err.message}${stderrBuf ? `\n服务 stderr:\n${stderrBuf}` : ""}`);
  }

  return { baseUrl, port, child };
}

/**
 * 通过 GET /api/projects（严格只读）选取实测作品 ID：
 * 优先选择已验收/归档（status === "approved" || archived，后端 edit.get 绝不落盘写 timeline.json）
 * 或磁盘上原本已存在 projects/<pid>/edit/timeline.json 且具备完整分镜/成片的真实项目。
 */
async function resolveSampleProjectId(baseUrl) {
  const res = await fetch(`${baseUrl}/api/projects`);
  if (!res.ok) {
    throw new Error(`GET /api/projects 请求失败：HTTP ${res.status}`);
  }
  const data = await res.json();
  const projects = Array.isArray(data?.projects) ? data.projects : [];
  if (projects.length === 0) {
    throw new Error("GET /api/projects 返回空项目列表，无法执行作品路由巡检");
  }

  const getId = (p) => p?.projectId || p?.id || "";
  const isReadOnlyProject = (p) => p?.status === "approved" || Boolean(p?.archived);
  const hasMedia = (p) => Boolean(p?.latestExport || p?.previewUrl);
  const hasExistingTimeline = (p) => {
    const id = getId(p);
    return Boolean(id) && fs.existsSync(path.join(ROOT, "projects", id, "edit", "timeline.json"));
  };

  const picked =
    projects.find(
      (p) => isReadOnlyProject(p) && !p.archived && p.hasStoryboard && p.hasComposition && hasMedia(p)
    ) ||
    projects.find((p) => isReadOnlyProject(p) && p.hasStoryboard && hasMedia(p)) ||
    projects.find(
      (p) => !p.archived && hasExistingTimeline(p) && p.hasStoryboard && hasMedia(p)
    ) ||
    projects.find((p) => isReadOnlyProject(p) && getId(p)) ||
    projects.find((p) => hasExistingTimeline(p) && getId(p)) ||
    projects.find((p) => !p.archived && getId(p)) ||
    projects[0];

  const pid = getId(picked);
  if (!pid) {
    throw new Error("无法从 /api/projects 响应中解析有效 projectId");
  }
  const roTag = isReadOnlyProject(picked) ? "只读已验收/归档" : "已有时间线";
  return { pid, title: picked.title || pid, totalProjects: projects.length, roTag };
}

/** 记录实机巡检前项目缓存目录的存在基线，供测毕仅清理本次新产生的临时缓存 */
function snapshotProjectCacheBaseline(pid) {
  const editDir = path.join(ROOT, "projects", pid, "edit");
  const previewsDir = path.join(ROOT, "previews");
  const previewCacheDir = path.join(previewsDir, "edit-cache");
  const previewPidDir = path.join(previewCacheDir, pid);
  return {
    editDir,
    existedEditDir: fs.existsSync(editDir),
    previewPidDir,
    existedPreviewPidDir: fs.existsSync(previewPidDir),
    previewCacheDir,
    existedPreviewCacheDir: fs.existsSync(previewCacheDir),
    previewsDir,
    existedPreviewsDir: fs.existsSync(previewsDir),
  };
}

/** 仅清理本次巡检新创建的临时目录，绝不删除巡检前已存在的任何既有文件 */
function cleanupNewlyCreatedCacheDirs(baseline) {
  if (!baseline) return [];
  const removed = [];
  if (!baseline.existedEditDir && fs.existsSync(baseline.editDir)) {
    fs.rmSync(baseline.editDir, { recursive: true, force: true });
    removed.push(relPath(baseline.editDir));
  }
  if (!baseline.existedPreviewPidDir && fs.existsSync(baseline.previewPidDir)) {
    fs.rmSync(baseline.previewPidDir, { recursive: true, force: true });
    removed.push(relPath(baseline.previewPidDir));
  }
  for (const [existed, dir] of [
    [baseline.existedPreviewCacheDir, baseline.previewCacheDir],
    [baseline.existedPreviewsDir, baseline.previewsDir],
  ]) {
    if (!existed && fs.existsSync(dir)) {
      try {
        if (fs.readdirSync(dir).length === 0) {
          fs.rmdirSync(dir);
        }
      } catch {
        // 目录非空或已被移除，安全忽略
      }
    }
  }
  return removed;
}

/**
 * 浏览器内执行的页面度量函数：
 * - 水平溢出检测（scrollWidth <= clientWidth）
 * - 三套本地开源可变字体加载校验（Inter / Noto Sans SC / JetBrains Mono）
 * - 全站可见文本 WCAG 2.1 AA 对比度校验（精确区分常规字 >=4.5:1、大字 >=3.0:1，并按标准豁免禁用/隐藏/媒体叠字）
 */
async function evaluatePageHealth(page, checkFonts) {
  return page.evaluate(async (requiredFonts) => {
    // 1. 主动触发并核验三套本地可变字体加载状态
    let fontStatus = null;
    if (requiredFonts && requiredFonts.length > 0 && document.fonts) {
      await Promise.all(
        requiredFonts.map((family) =>
          document.fonts.load(`400 14px "${family}"`).catch(() => [])
        )
      );
      await document.fonts.ready;
      const loadedFamilies = new Set();
      for (const face of document.fonts) {
        if (face.status === "loaded") {
          loadedFamilies.add(face.family.replace(/^["']|["']$/g, ""));
        }
      }
      fontStatus = requiredFonts.map((family) => ({
        family,
        loaded: loadedFamilies.has(family),
      }));
    }

    // 2. 水平溢出检测
    const rootEl = document.documentElement;
    const overflowX = Math.max(0, rootEl.scrollWidth - rootEl.clientWidth);

    // 3. WCAG 2.1 AA 可见文本对比度计算工具
    function parseRgba(str) {
      if (!str || str === "transparent") return [0, 0, 0, 0];
      const m = str.match(
        /rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)/
      );
      if (!m) return null;
      let a = 1;
      if (m[4] !== undefined) {
        a = m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      }
      return [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]), Number.isNaN(a) ? 1 : a];
    }

    function compositeOver(fg, bg) {
      const a = fg[3];
      if (a >= 0.999) return [fg[0], fg[1], fg[2], 1];
      if (a <= 0.001) return bg;
      return [
        fg[0] * a + bg[0] * (1 - a),
        fg[1] * a + bg[1] * (1 - a),
        fg[2] * a + bg[2] * (1 - a),
        1,
      ];
    }

    function relativeLuminance(rgb) {
      const lin = (v) => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
    }

    function contrastRatio(c1, c2) {
      const l1 = relativeLuminance(c1);
      const l2 = relativeLuminance(c2);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }

    function isHiddenOrSrOnly(el, cs) {
      if (
        cs.display === "none" ||
        cs.visibility === "hidden" ||
        cs.visibility === "collapse" ||
        parseFloat(cs.opacity) <= 0.01
      ) {
        return true;
      }
      if (cs.clip === "rect(0px, 0px, 0px, 0px)" || cs.clipPath === "inset(50%)") {
        return true;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width <= 1 && rect.height <= 1 && cs.overflow === "hidden") return true;
      if (rect.width < 1 || rect.height < 1) return true;
      return false;
    }

    function isDisabledOrInactive(el) {
      if (
        el.disabled === true ||
        el.getAttribute("aria-disabled") === "true" ||
        el.matches(":disabled")
      ) {
        return true;
      }
      return Boolean(
        el.closest("[disabled], [aria-disabled='true'], .is-disabled, [inert]")
      );
    }

    // 确认祖先链可见性、合成透明背景色，并识别直接覆于图片/视频/渐变上的非实底叠字
    function resolveEffectiveBackdrop(el) {
      const bgLayers = [];
      let effectiveOpacity = 1;
      let hasNonSolidMediaBackdrop = false;
      let cur = el;

      while (cur && cur.nodeType === 1) {
        const cs = getComputedStyle(cur);
        if (
          cs.display === "none" ||
          cs.visibility === "hidden" ||
          cs.visibility === "collapse"
        ) {
          return { hidden: true };
        }
        const op = parseFloat(cs.opacity);
        if (!Number.isNaN(op)) effectiveOpacity *= op;
        if (effectiveOpacity <= 0.01) return { hidden: true };

        if (cs.clip === "rect(0px, 0px, 0px, 0px)" || cs.clipPath === "inset(50%)") {
          return { hidden: true };
        }

        const bg = parseRgba(cs.backgroundColor);
        const hasBgImage = cs.backgroundImage && cs.backgroundImage !== "none";
        if (bg && bg[3] > 0.01) {
          bgLayers.push([bg[0], bg[1], bg[2], bg[3] * effectiveOpacity]);
          if (bg[3] * effectiveOpacity >= 0.99) break;
        } else if (hasBgImage) {
          hasNonSolidMediaBackdrop = true;
        }
        cur = cur.parentElement;
      }

      const isDark = document.documentElement.dataset.studioMode === "darkroom";
      let acc = isDark ? [17, 17, 19, 1] : [255, 255, 255, 1];
      for (let i = bgLayers.length - 1; i >= 0; i--) {
        acc = compositeOver(bgLayers[i], acc);
      }

      return {
        hidden: false,
        bg: acc,
        effectiveOpacity,
        hasNonSolidMediaBackdrop,
      };
    }

    const skipTags = new Set([
      "SCRIPT",
      "STYLE",
      "NOSCRIPT",
      "TEMPLATE",
      "SVG",
      "OPTION",
      "HEAD",
      "TITLE",
    ]);

    const checkedElements = new Set();
    const aaFailList = [];
    let aaChecked = 0;

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const txt = (node.nodeValue || "").trim();
      if (!txt) continue;
      // 跳过纯符号装饰字符（如分隔符 · / × | 等）
      if (!/[\p{L}\p{N}]/u.test(txt)) continue;

      const el = node.parentElement;
      if (!el || checkedElements.has(el)) continue;
      checkedElements.add(el);

      if (skipTags.has(el.tagName) || el.closest("svg, script, style, template")) continue;
      if (el.closest("[hidden], [aria-hidden='true']")) continue;
      if (isDisabledOrInactive(el)) continue;

      const cs = getComputedStyle(el);
      if (isHiddenOrSrOnly(el, cs)) continue;

      // 跳过被滚动裁切完全移出可见父容器或视口左/上负坐标的隐藏元素
      const rect = el.getBoundingClientRect();
      if (rect.right <= 0 || rect.bottom <= 0) continue;

      const backdrop = resolveEffectiveBackdrop(el);
      if (backdrop.hidden) continue;
      // 直接浮在渐变/图片上且无实色底衬的叠字（如带阴影的封面水印）跳过像素不可知项
      if (backdrop.hasNonSolidMediaBackdrop) continue;

      const rawFg = parseRgba(cs.color);
      if (!rawFg) continue;
      const fg = compositeOver(
        [rawFg[0], rawFg[1], rawFg[2], rawFg[3] * backdrop.effectiveOpacity],
        backdrop.bg
      );

      const fontSize = parseFloat(cs.fontSize) || 14;
      const fontWeight = parseInt(cs.fontWeight, 10) || 400;
      const isLargeText = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
      const minRatio = isLargeText ? 3.0 : 4.5;
      const ratio = contrastRatio(fg, backdrop.bg);

      aaChecked++;
      if (ratio < minRatio - 0.01) {
        if (aaFailList.length < 15) {
          const cls =
            typeof el.className === "string" && el.className.trim()
              ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".")
              : "";
          aaFailList.push({
            selector: `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${cls}`,
            text: txt.slice(0, 36),
            ratio: Number(ratio.toFixed(2)),
            required: minRatio,
            fontSize: Number(fontSize.toFixed(1)),
            fontWeight,
            fg: `rgb(${Math.round(fg[0])},${Math.round(fg[1])},${Math.round(fg[2])})`,
            bg: `rgb(${Math.round(backdrop.bg[0])},${Math.round(backdrop.bg[1])},${Math.round(backdrop.bg[2])})`,
          });
        }
      }
    }

    return {
      overflowX,
      scrollWidth: rootEl.scrollWidth,
      clientWidth: rootEl.clientWidth,
      studioMode: rootEl.dataset.studioMode || "",
      aaChecked,
      aaFails: aaFailList.length,
      aaFailList,
      fontStatus,
    };
  }, checkFonts ? REQUIRED_VARIABLE_FONTS : []);
}

async function waitForRouteSettled(page, isEditor) {
  if (isEditor) {
    await page
      .waitForFunction(
        () => {
          const root = document.getElementById("root");
          return root && root.children.length > 0 && !/正在载入/.test(root.textContent || "");
        },
        { timeout: 15000 }
      )
      .catch(() => {});
  } else {
    await page
      .waitForFunction(
        () => {
          const main = document.getElementById("main-canvas");
          if (!main) return false;
          const loading = main.querySelector(".loading-state");
          if (loading && loading.offsetParent !== null) return false;
          return main.children.length > 0;
        },
        { timeout: 15000 }
      )
      .catch(() => {});
  }
  await page.evaluate(() => document.fonts?.ready).catch(() => {});
  await wait(450);
}

async function runLiveGate({ base, snapshotsDir }) {
  const t0 = Date.now();
  console.log("\n=== AI Video Studio · 实机视觉与无障碍防回归门禁 (--live) ===");

  let serverHandle = null;
  let browser = null;
  let activeSignalsBound = false;
  let cacheBaseline = null;

  const cleanupSyncHandler = () => {
    if (serverHandle?.child && serverHandle.child.exitCode === null) {
      try {
        serverHandle.child.kill("SIGTERM");
      } catch {
        // 忽略清理异常
      }
    }
  };

  try {
    let baseUrl = (base || "").replace(/\/+$/, "");
    if (!baseUrl) {
      serverHandle = await startTempWorkbenchServer();
      baseUrl = serverHandle.baseUrl;
      process.once("SIGINT", cleanupSyncHandler);
      process.once("SIGTERM", cleanupSyncHandler);
      activeSignalsBound = true;
      console.log(`已自动拉起只读临时工作台服务：${baseUrl}（端口 ${serverHandle.port}，测毕自动释放）`);
    } else {
      console.log(`复用指定工作台地址：${baseUrl}（严格只读巡检）`);
    }

    const sample = await resolveSampleProjectId(baseUrl);
    cacheBaseline = snapshotProjectCacheBaseline(sample.pid);
    console.log(
      `已通过 GET /api/projects 自动定位实测作品：${sample.pid}（${sample.title}，${sample.roTag}，共 ${sample.totalProjects} 个项目）`
    );

    if (snapshotsDir) {
      fs.mkdirSync(path.resolve(snapshotsDir), { recursive: true });
      console.log(`视觉回归截图输出目录：${path.resolve(snapshotsDir)}`);
    }

    const executablePath = findChromeExecutable();
    browser = await puppeteer.launch({
      executablePath,
      headless: true,
      args: [
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--disable-background-networking",
        "--disable-sync",
        "--no-first-run",
        "--mute-audio",
      ],
    });

    const pid = encodeURIComponent(sample.pid);
    const plan = [
      // ---- 1440×900 桌面端核心全路由（12 视图）----
      { key: "01_inbox_1440", url: "/#inbox", w: 1440, h: 900, checkFonts: true },
      { key: "02_videos_1440", url: "/#videos", w: 1440, h: 900 },
      { key: "03_tasks_1440", url: "/#tasks", w: 1440, h: 900 },
      { key: "04_looks_1440", url: "/#looks", w: 1440, h: 900 },
      { key: "05_looks_N069_1440", url: "/#looks?id=N069", w: 1440, h: 900 },
      { key: "06_assets_1440", url: "/#assets", w: 1440, h: 900 },
      { key: "07_projects_1440", url: "/#projects", w: 1440, h: 900 },
      { key: "08_toolbox_1440", url: "/#toolbox", w: 1440, h: 900 },
      { key: "09_system_1440", url: "/#system", w: 1440, h: 900 },
      { key: "10_watch_1440", url: `/#watch/${pid}`, w: 1440, h: 900 },
      { key: "11_storyboard_1440", url: `/#storyboard/${pid}`, w: 1440, h: 900 },
      {
        key: "12_editor_1440",
        url: `/assets/editor/index.html?project=${pid}`,
        w: 1440,
        h: 900,
        isEditor: true,
        checkFonts: true,
      },

      // ---- 390×844 移动端核心响应路由（7 视图）----
      { key: "13_inbox_390", url: "/#inbox", w: 390, h: 844 },
      { key: "14_videos_390", url: "/#videos", w: 390, h: 844 },
      { key: "15_tasks_390", url: "/#tasks", w: 390, h: 844 },
      { key: "16_looks_390", url: "/#looks", w: 390, h: 844 },
      { key: "17_assets_390", url: "/#assets", w: 390, h: 844 },
      { key: "18_watch_390", url: `/#watch/${pid}`, w: 390, h: 844 },
      { key: "19_storyboard_390", url: `/#storyboard/${pid}`, w: 390, h: 844 },

      // ---- 1024×768 紧凑剪辑台视口（1 视图）----
      {
        key: "20_editor_1024",
        url: `/assets/editor/index.html?project=${pid}`,
        w: 1024,
        h: 768,
        isEditor: true,
      },
    ];

    const results = [];
    let failedViews = 0;
    let totalAaChecked = 0;
    let totalAaFails = 0;
    let fontSummary = null;

    for (const item of plan) {
      const page = await browser.newPage();
      const pageErrors = [];
      const consoleErrors = [];
      const badHttp = [];

      page.on("pageerror", (err) => pageErrors.push(err.message));
      page.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push(msg.text());
      });
      page.on("response", (res) => {
        if (res.status() >= 400) {
          badHttp.push(`${res.status()} ${res.url()}`);
        }
      });

      try {
        await page.setViewport({ width: item.w, height: item.h, deviceScaleFactor: 1 });
        await page.goto(`${baseUrl}${item.url}`, {
          waitUntil: "networkidle2",
          timeout: 30000,
        });
        await waitForRouteSettled(page, Boolean(item.isEditor));

        const metrics = await evaluatePageHealth(page, Boolean(item.checkFonts));

        if (snapshotsDir) {
          const snapPath = path.join(path.resolve(snapshotsDir), `${item.key}.png`);
          await page.screenshot({ path: snapPath, type: "png" });
        }

        const fontMissing = (metrics.fontStatus || []).filter((f) => !f.loaded);
        if (item.checkFonts && !item.isEditor) {
          fontSummary = metrics.fontStatus;
        }

        const viewPassed =
          pageErrors.length === 0 &&
          consoleErrors.length === 0 &&
          badHttp.length === 0 &&
          metrics.overflowX === 0 &&
          metrics.aaFails === 0 &&
          fontMissing.length === 0;

        totalAaChecked += metrics.aaChecked;
        totalAaFails += metrics.aaFails;
        if (!viewPassed) failedViews++;

        const vpTag = `${item.w}x${item.h}`;
        const tag = viewPassed ? "PASS" : "FAIL";
        console.log(
          `[${tag}] ${item.key.padEnd(20)} (${vpTag.padEnd(8)})  ` +
            `err=${pageErrors.length + consoleErrors.length}  http4xx=${badHttp.length}  ` +
            `overflowX=${metrics.overflowX}px  AA=${metrics.aaFails}/${metrics.aaChecked}` +
            (metrics.fontStatus
              ? `  fonts=${metrics.fontStatus.filter((f) => f.loaded).length}/${metrics.fontStatus.length}`
              : "")
        );

        if (!viewPassed) {
          for (const e of pageErrors) console.log(`       [pageerror] ${e}`);
          for (const e of consoleErrors) console.log(`       [console.error] ${e}`);
          for (const h of badHttp) console.log(`       [HTTP>=400] ${h}`);
          if (metrics.overflowX > 0) {
            console.log(
              `       [水平溢出] scrollWidth(${metrics.scrollWidth}) > clientWidth(${metrics.clientWidth})`
            );
          }
          for (const f of fontMissing) {
            console.log(`       [字体未加载] ${f.family}`);
          }
          for (const a of metrics.aaFailList) {
            console.log(
              `       [WCAG AA 失败] ${a.selector} "${a.text}"  对比度=${a.ratio}:1 < ${a.required}:1  (${a.fg} on ${a.bg}, ${a.fontSize}px/${a.fontWeight})`
            );
          }
        }

        results.push({ item, metrics, viewPassed });
      } finally {
        await page.close().catch(() => {});
      }
    }

    const elapsedSec = ((Date.now() - t0) / 1000).toFixed(1);
    const fontText = fontSummary
      ? fontSummary.map((f) => `${f.family}:${f.loaded ? "OK" : "MISS"}`).join(" / ")
      : "未抽检";
    console.log(
      `\n实机门禁结论：${plan.length - failedViews}/${plan.length} 视图通过，` +
        `WCAG AA 失败 ${totalAaFails}/${totalAaChecked}，可变字体 [${fontText}]（耗时 ${elapsedSec}s）。`
    );

    return failedViews === 0;
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    if (serverHandle) {
      await stopChildProcess(serverHandle.child);
      if (activeSignalsBound) {
        process.off("SIGINT", cleanupSyncHandler);
        process.off("SIGTERM", cleanupSyncHandler);
      }
      console.log(`已安全关闭临时工作台服务（端口 ${serverHandle.port} 已释放）。`);
    }
    const cleaned = cleanupNewlyCreatedCacheDirs(cacheBaseline);
    if (cleaned.length > 0) {
      console.log(`已清理本次巡检产生的临时只读缓存：${cleaned.join("、")}`);
    }
  }
}

// ============================================================================
// 命令行参数解析与主入口
// ============================================================================

function printHelp() {
  console.log(`AI Video Studio · 视觉与样式设计系统 CI 门禁

用法：
  node tools/visual_design_gate.mjs [模式] [选项]

模式（默认 --static）：
  --static              执行 5 条设计系统静态红线检查（秒级完成）
  --live                启动无头浏览器执行全站实机视觉/溢出/字体/WCAG AA 门禁（严格只读）
  --all                 依次执行 --static 与 --live

选项（用于 --live / --all）：
  --base=<URL>          复用已运行的工作台地址（缺省时自动寻找空闲端口启停临时服务）
  --snapshots=<DIR>     同步输出核心路由 1440/390/1024 视觉回归截图到指定目录
  -h, --help            显示本帮助信息`);
}

function parseCliArgs(argv) {
  const opts = {
    static: false,
    live: false,
    all: false,
    help: false,
    base: "",
    snapshots: "",
  };

  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--static") {
      opts.static = true;
    } else if (arg === "--live") {
      opts.live = true;
    } else if (arg === "--all") {
      opts.all = true;
    } else if (arg === "--help" || arg === "-h") {
      opts.help = true;
    } else if (arg.startsWith("--base=")) {
      opts.base = arg.slice("--base=".length);
    } else if (arg === "--base" && argv[i + 1]) {
      opts.base = argv[++i];
    } else if (arg.startsWith("--snapshots=")) {
      opts.snapshots = arg.slice("--snapshots=".length);
    } else if (arg === "--snapshots" && argv[i + 1]) {
      opts.snapshots = argv[++i];
    } else {
      throw new Error(`无法识别的参数：${arg}`);
    }
  }

  if (!opts.static && !opts.live && !opts.all && !opts.help) {
    opts.static = true;
  }
  return opts;
}

async function main() {
  let opts;
  try {
    opts = parseCliArgs(process.argv);
  } catch (err) {
    console.error(`参数错误：${err.message}\n`);
    printHelp();
    process.exit(2);
  }

  if (opts.help) {
    printHelp();
    return;
  }

  const runStatic = opts.static || opts.all;
  const runLive = opts.live || opts.all;

  let allOk = true;
  if (runStatic) {
    const ok = runStaticGate();
    allOk = allOk && ok;
  }
  if (runLive) {
    const ok = await runLiveGate({
      base: opts.base,
      snapshotsDir: opts.snapshots,
    });
    allOk = allOk && ok;
  }

  if (!allOk) {
    process.exitCode = 1;
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
) {
  main().catch((err) => {
    console.error(`\n[门禁异常终止] ${err.stack || err.message}`);
    process.exit(1);
  });
}
