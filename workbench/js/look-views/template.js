/** 模板试换（T12）：分区展示可替换槽位、锁定项、依赖与输出边界，并复用实时参数舞台试换文字/配色/画幅；同步导出给普通 live 视图共用。 */
import { looks, esc } from "../look-api.js";
import { paramPanel } from "../look-params.js";
import { lookStage, transport } from "../look-stage.js";

export const ready = (item, _profile, live) => Boolean(live && item?.stageUrl);

/** 通用实时调参舞台（供 T12 与 T03 等入口共用，避免重复实现） */
export function mountLive(host, { store, toast, item, redraw, type = "", showBack = true, extraHtml = "" }) {
  const { state } = store;
  const live = item.sample || store.live;
  const main = !item.sample;
  // 同一条的第二个样片有自己的可调项，只用来看；写进作品的始终是第一个的设置
  const mine = main ? state : (state.other ||= {});
  const aspects = item.availableAspects || ["16:9"];
  if (!aspects.includes(state.viewingAspect)) state.viewingAspect = aspects[0];

  host.innerHTML = `
    <div class="lk2-live">
      <div class="lk2-live-stage"><div class="lk2-bezel"><div data-live></div><div class="lk-transport" data-bar></div></div></div>
      <div class="lk2-live-side">
        <div class="lk2-lab-head">
          <strong>${type === "T03" ? "改参数试试" : "换成我的内容"}</strong>
          ${showBack ? `<button type="button" class="lk2-link" data-st="to-video">看原样片</button>` : ""}
        </div>
        ${type === "T03" ? `<p class="lk2-meta-text">这里改的是动作本身。画面下方的倍速只影响你看的快慢</p>` : ""}
        ${
          aspects.length > 1
            ? `<div class="lk2-seg-group" role="group" aria-label="画幅">${aspects
                .map(
                  (a) =>
                    `<button type="button" class="lk2-seg-btn" data-aspect="${a}" aria-pressed="${a === state.viewingAspect}">${
                      { "16:9": "横屏", "9:16": "竖屏", "1:1": "方形" }[a] || a
                    }</button>`
                )
                .join("")}</div>`
            : ""
        }
        <div class="lk-tune" data-params></div>
        <div class="lk2-btn-row">
          <button type="button" class="lk2-btn lk2-btn-sm" data-live-reset>恢复默认</button>
        </div>
        ${extraHtml}
      </div>
    </div>`;

  const $ = (s) => host.querySelector(s);
  const now = () => ({ params: mine.params || {}, duration: mine.paramSec || null });
  let bar;
  const stage = lookStage($("[data-live]"), {
    id: live.id,
    title: item.title,
    aspect: state.viewingAspect,
    ...now(),
    onReady: (i) => bar?.setDuration(i.duration),
  });
  bar = transport($("[data-bar]"), {
    duration: live.duration,
    targets: () => [stage],
    fullscreen: () => stage.frame,
    audioUrl: live.audio,
    extra: true,
    marks: () => (item.segments || []).map((s) => s.start),
    onTime: () => {},
  });
  const panel = paramPanel($("[data-params]"), live, {
    onError: (m) => toast(m, true),
    onChange: (_all, changed, sec) => {
      mine.params = changed;
      mine.paramSec = sec;
      stage.update({ params: changed, duration: sec }, 300);
    },
  });
  if ((mine.params && Object.keys(mine.params).length) || mine.paramSec) {
    panel.set(mine.params || {}, mine.paramSec);
  }

  $("[data-live-reset]")?.addEventListener("click", () => panel.set({}, null));
  $("[data-st=to-video]")?.addEventListener("click", () => {
    state.stageMode = "video";
    redraw();
  });
  host.querySelectorAll("[data-aspect]").forEach((b) =>
    b.addEventListener("click", () => {
      state.viewingAspect = b.dataset.aspect;
      host.querySelectorAll("[data-aspect]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      stage.update({ aspect: state.viewingAspect });
    })
  );

  return () => {
    bar.stop();
    stage.destroy();
  };
}

export function mount(host, { store, toast, item, profile, live, redraw }) {
  const meta = profile?.templateMeta || null;
  const slots = meta?.slots?.length
    ? meta.slots
    : (live?.params || []).map((p) => ({
        key: p.key,
        label: p.label || p.key,
        effect: p.note || "实时替换预览画面中的对应内容",
        example: p.default != null ? String(p.default) : "",
      }));
  const locked = Array.isArray(meta?.locked) ? meta.locked : [];
  const deps = Array.isArray(meta?.deps) ? meta.deps : [];
  const outputNote = meta?.outputNote || "实时预览仅用于试看；点击「保存要求」才写进作品。";

  const extraHtml = `
    <div class="lk2-tpl-acts" role="group" aria-label="试换与交付动作">
      <button type="button" class="lk2-btn lk2-btn-sm" data-tpl="preview">实时试做预览</button>
      <button type="button" class="lk2-btn lk2-btn-sm lk2-btn-primary" data-tpl="save">保存要求（写进作品）</button>
      <button type="button" class="lk2-btn lk2-btn-sm" data-tpl="export-mp4">导出视频</button>
      <button type="button" class="lk2-btn lk2-btn-sm" data-tpl="export-html">导出离线网页</button>
    </div>
    <p class="lk2-meta-text lk2-tpl-note">${esc(outputNote)}</p>
    <div class="lk2-tpl-grid">
      <section class="lk2-tpl-box is-slot">
        <span class="lk2-eyebrow">可替换槽位（${slots.length} 项）</span>
        ${
          slots.length
            ? `<ul>${slots
                .map(
                  (s) =>
                    `<li><strong>${esc(s.label)}</strong><span>${esc(s.effect || "")}</span>${s.example ? `<small>示例：${esc(s.example)}</small>` : ""}</li>`
                )
                .join("")}</ul>`
            : `<p class="lk2-meta-text">当前样片暂无声明槽位。</p>`
        }
      </section>
      <section class="lk2-tpl-box is-lock">
        <span class="lk2-eyebrow">固定不可改</span>
        ${
          locked.length
            ? `<ul>${locked.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`
            : `<p class="lk2-meta-text">视角、结构规律与核心动画节奏随模板固定。</p>`
        }
      </section>
      <section class="lk2-tpl-box is-deps">
        <span class="lk2-eyebrow">依赖与输出边界</span>
        ${
          deps.length
            ? `<ul>${deps.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`
            : `<p class="lk2-meta-text">离线运行，无外部网络依赖。</p>`
        }
      </section>
    </div>`;

  const stop = mountLive(host, { store, toast, item, redraw, type: "T12", showBack: true, extraHtml });

  host.querySelector('[data-tpl="preview"]')?.addEventListener("click", () => {
    host.querySelector(".lk-params :is(input,textarea,select)")?.focus({ preventScroll: true });
    host.querySelector(".lk2-live-stage")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    toast("已定位到实时试做参数区，修改即刻刷新左侧画面");
  });
  host.querySelector('[data-tpl="save"]')?.addEventListener("click", () => {
    document.querySelector('.lk2-page [data-act="apply"]')?.click();
  });
  host.querySelector('[data-tpl="export-mp4"]')?.addEventListener("click", () => {
    document.querySelector('.lk2-page [data-more="export-mp4"]')?.click();
  });
  host.querySelector('[data-tpl="export-html"]')?.addEventListener("click", () => {
    document.querySelector('.lk2-page [data-more="export-html"]')?.click();
  });

  const runnerHost = document.createElement("section");
  runnerHost.className = "lk2-runner";
  runnerHost.setAttribute("data-runner-box", "");
  runnerHost.setAttribute("aria-label", "运行器试做与产物溯源");
  host.append(runnerHost);
  const stopRunner = mountRunner(runnerHost, { store, toast, profile, live });

  return () => {
    stopRunner?.();
    stop?.();
  };
}

const RUN_STATUS_META = {
  queued: { label: "排队中", cls: "is-pending" },
  running: { label: "渲染中", cls: "is-running" },
  done: { label: "已验证可播", cls: "is-done" },
  failed: { label: "未执行失败", cls: "is-failed" },
  interrupted: { label: "已中断", cls: "is-failed" },
  cancelled: { label: "已取消", cls: "is-muted" },
};

const fmtBytes = (n) => {
  const num = Number(n || 0);
  if (!num) return "—";
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
};

const fmtTime = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 19).replace("T", " ");
  const p = (x) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

const fmtParams = (params) => {
  const ent = Object.entries(params || {});
  if (!ent.length) return "默认参数";
  return ent
    .slice(0, 4)
    .map(([k, v]) => {
      const sv = typeof v === "string" && v.startsWith("data:") ? "自定义图片" : String(v);
      return `${k}=${sv.length > 18 ? `${sv.slice(0, 18)}…` : sv}`;
    })
    .join("、") + (ent.length > 4 ? ` 等 ${ent.length} 项` : "");
};

/** 持久化异步试做运行器面板（QA18 / QA26）：状态、项目选择、异步轮询、断线红框保输入、来源与产物严格分栏。 */
function mountRunner(host, { store, toast, profile, live }) {
  let alive = true;
  let pollTimer = null;
  let runner = { online: true, engine: "local-chromium", reason: "正在检测运行器状态…", estimate: { seconds: 10, cost: "本机逐帧渲染（无外部API费用）", durationRange: [1, 60] } };
  let runs = [];
  let projects = [];
  let selectedPid = "";
  let noteText = "";
  let busy = false;
  let errMsg = "";
  let activeRunId = "";

  const projName = (pid) => {
    if (!pid) return "仅模板试跑";
    const hit = projects.find((p) => (p.projectId || p.id) === pid);
    return hit?.title || hit?.name || pid;
  };

  const latestSource = () => {
    const first = runs[0]?.source;
    if (first) return first;
    return {
      assetId: profile.id,
      assetName: profile.name || profile.id,
      revision: profile.revision ?? store.state?.detailData?.asset?.revision ?? "—",
      sampleSha: live?.sampleSha || "",
      origin: live?.id ? `library/samples/${live.id}` : "当前模板实时参数",
    };
  };

  const draw = () => {
    if (!alive || !host.isConnected) return;
    const est = runner.estimate || { seconds: 10, cost: "本机逐帧渲染（无外部API费用）" };
    const src = latestSource();
    const badgeCls = runner.online ? "is-online" : "is-offline";
    const badgeTxt = runner.online ? "运行器在线" : "运行器已断开 / 离线";
    const runningNow = busy || runs.some((r) => r.id === activeRunId && (r.status === "queued" || r.status === "running"));

    const runsHtml = runs.length
      ? runs
          .map((r) => {
            const meta = RUN_STATUS_META[r.status] || { label: r.status || "未知", cls: "is-muted" };
            const art = r.status === "done" && r.artifact?.verified && r.artifact?.url ? r.artifact : null;
            const kindLabel = r.kind === "project_trial" ? `项目试做 · ${projName(r.projectId)}` : "模板试跑";
            const inp = r.inputs || {};
            return `<article class="lk2-runner-card ${meta.cls}" data-run-id="${esc(r.id)}">
              <header class="lk2-runner-card-head">
                <span class="lk2-runner-badge ${meta.cls}">${esc(meta.label)}</span>
                <strong>${esc(kindLabel)}</strong>
                <span class="lk2-meta-text">${esc(fmtTime(r.createdAt))}</span>
              </header>
              <dl class="lk2-runner-card-meta">
                <div><dt>记录编号</dt><dd class="mono">${esc(r.id)}</dd></div>
                <div><dt>参数与画幅</dt><dd>${esc(fmtParams(inp.params))} · ${esc(inp.aspect || "16:9")} · ${esc(inp.duration ?? "—")}s</dd></div>
                ${inp.note ? `<div><dt>试做备注</dt><dd>${esc(inp.note)}</dd></div>` : ""}
              </dl>
              ${r.error ? `<p class="lk2-runner-card-err" role="alert">失败原因：${esc(r.error)}</p>` : ""}
              ${
                art
                  ? `<div class="lk2-runner-artifact">
                      <video controls preload="metadata" playsinline src="${esc(art.url)}" aria-label="已验证试做视频 ${esc(r.id)}"></video>
                      <div class="lk2-runner-artifact-bar">
                        <span class="lk2-meta-text">${esc(art.width)}×${esc(art.height)} · ${esc(art.duration)}s · ${esc(fmtBytes(art.bytes))} · SHA-256 <code class="mono">${esc(String(art.sha256 || "").slice(0, 12))}</code></span>
                        <a class="lk2-btn lk2-btn-sm" href="${esc(art.url)}" download="${esc(r.assetId)}-${esc(r.id)}.mp4">下载 MP4</a>
                      </div>
                    </div>`
                  : ""
              }
            </article>`;
          })
          .join("")
      : `<p class="lk2-meta-text lk2-runner-empty">暂无试做运行记录。调整上方参数后点击「运行器真实试做」，产物会持久化保留在此处供回溯与播放。</p>`;

    host.innerHTML = `
      <div class="lk2-runner-head">
        <div class="lk2-runner-title">
          <span class="lk2-eyebrow">异步试做与产物溯源</span>
          <h3>运行器试做与产物溯源</h3>
        </div>
        <span class="lk2-runner-status ${badgeCls}" data-runner-status="${runner.online ? "online" : "offline"}" title="${esc(runner.reason || "")}">${esc(badgeTxt)}</span>
      </div>
      <p class="lk2-meta-text lk2-runner-est">预计耗时约 ${esc(est.seconds ?? 10)} 秒 · ${esc(est.cost || "本机逐帧渲染（无外部API费用）")}${runner.online ? "" : ` · ${esc(runner.reason || "当前不可执行新任务")}`}</p>
      <div class="lk2-runner-controls">
        <label class="lk2-runner-field">
          <span>目标去向</span>
          <select data-runner-project>
            <option value=""${selectedPid ? "" : " selected"}>仅模板试跑</option>
            ${projects
              .map((p) => {
                const pid = p.projectId || p.id;
                const label = p.title || p.name || pid;
                return `<option value="${esc(pid)}"${pid === selectedPid ? " selected" : ""}>项目试做：${esc(label)}（不改正式轨）</option>`;
              })
              .join("")}
          </select>
        </label>
        <label class="lk2-runner-field lk2-runner-field-note">
          <span>试做备注（可选）</span>
          <input type="text" data-runner-note maxlength="200" value="${esc(noteText)}" placeholder="例如：开场三秒标题配色试换">
        </label>
        <button type="button" class="lk2-btn lk2-btn-primary lk2-runner-go" data-runner-go${runningNow ? " disabled" : ""}>${runningNow ? "运行器处理中…" : "运行器真实试做"}</button>
      </div>
      ${errMsg ? `<div class="lk2-runner-error" role="alert" data-runner-error><strong>试做未执行 / 失败</strong><span>${esc(errMsg)}（已保留你当前的全部参数、项目选择与备注）</span></div>` : ""}
      <div class="lk2-runner-split">
        <section class="lk2-runner-col lk2-runner-source" aria-label="参考来源">
          <span class="lk2-eyebrow">参考来源（只读）</span>
          <dl class="lk2-runner-dl">
            <div><dt>资产编号</dt><dd class="mono">${esc(src.assetId || profile.id)}</dd></div>
            <div><dt>修订版本</dt><dd>第 ${esc(src.revision ?? "—")} 次修订</dd></div>
            <div><dt>样片校验</dt><dd class="mono">${esc(src.sampleSha ? String(src.sampleSha).slice(0, 8) : "—")}</dd></div>
            <div><dt>来源说明</dt><dd>${esc(src.origin || "模板源码")}</dd></div>
          </dl>
          <p class="lk2-meta-text">参考来源与试做产物严格分开记录；项目试做仅写入预览目录，绝不改写项目正式脚本、剪辑轨或主版本。</p>
        </section>
        <section class="lk2-runner-col lk2-runner-results" aria-label="试做与运行产物">
          <div class="lk2-runner-res-head">
            <span class="lk2-eyebrow">试做与运行产物（持久化可追溯 · ${runs.length} 条）</span>
            <button type="button" class="lk2-link" data-runner-refresh>刷新记录</button>
          </div>
          <div class="lk2-runner-list">${runsHtml}</div>
        </section>
      </div>`;

    host.querySelector("[data-runner-project]")?.addEventListener("change", (e) => {
      selectedPid = e.target.value;
    });
    host.querySelector("[data-runner-note]")?.addEventListener("input", (e) => {
      noteText = e.target.value;
    });
    host.querySelector("[data-runner-refresh]")?.addEventListener("click", () => {
      refreshAll();
    });
    host.querySelector("[data-runner-go]")?.addEventListener("click", () => {
      submitRun();
    });
  };

  const schedulePoll = (runId) => {
    clearTimeout(pollTimer);
    if (!alive || !runId) return;
    pollTimer = setTimeout(async () => {
      if (!alive) return;
      try {
        const res = await looks.act("runstatus", { runId });
        if (!alive) return;
        if (res.runner) runner = res.runner;
        const r = res.run;
        if (r) {
          const idx = runs.findIndex((x) => x.id === r.id);
          if (idx >= 0) runs[idx] = r;
          else runs.unshift(r);
          if (r.status === "queued" || r.status === "running") {
            draw();
            schedulePoll(runId);
            return;
          }
          activeRunId = "";
          if (r.status === "done") {
            errMsg = "";
            toast?.(`试做完成，产物已验证可播（${r.id}）`);
          } else {
            errMsg = r.error || `运行未完成（状态：${r.status}）`;
            toast?.(errMsg, true);
          }
          draw();
          refreshAll();
        }
      } catch (err) {
        if (!alive) return;
        activeRunId = "";
        runner = { ...runner, online: false, reason: err.message || "无法连接运行器" };
        errMsg = err.message || "轮询运行状态失败";
        draw();
      }
    }, 1500);
  };

  const refreshAll = async () => {
    try {
      const [st, listRes] = await Promise.all([
        looks.act("runner").catch((err) => ({ online: false, engine: "local-chromium", reason: err.message || "无法连接运行器", estimate: runner.estimate })),
        looks.act("runs", { id: profile.id }).catch(() => null),
      ]);
      if (!alive) return;
      if (st) runner = st;
      if (listRes?.items) runs = listRes.items;
      if (listRes?.runner) runner = listRes.runner;
      draw();
      const pending = runs.find((r) => r.status === "queued" || r.status === "running");
      if (pending && !activeRunId) {
        activeRunId = pending.id;
        schedulePoll(pending.id);
      }
    } catch {
      if (alive) draw();
    }
  };

  const submitRun = async () => {
    if (busy || !alive) return;
    const { state } = store;
    const payload = {
      id: profile.id,
      params: { ...(state.params || {}) },
      aspect: state.viewingAspect || live?.aspects?.[0] || "16:9",
      duration: state.paramSec || live?.duration || null,
      selectedTraits: (state.selectedTraits || []).map((t) => t.label || t.dimLabel || t.id).filter(Boolean),
      note: noteText.trim(),
    };
    busy = true;
    errMsg = "";
    draw();
    try {
      const res = selectedPid
        ? await looks.project(selectedPid, "trial", payload)
        : await looks.act("run", payload);
      if (!alive) return;
      busy = false;
      if (res.runner) runner = res.runner;
      if (res.run) {
        runs = [res.run, ...runs.filter((x) => x.id !== res.run.id)];
        activeRunId = res.run.id;
        toast?.("已提交到运行器，正在后台逐帧渲染…");
        draw();
        schedulePoll(res.run.id);
      }
    } catch (err) {
      if (!alive) return;
      busy = false;
      activeRunId = "";
      const offline = err.status === 503 || err.code === "RUNNER_OFFLINE" || !err.status;
      if (offline) {
        runner = { ...runner, online: false, reason: err.message || "运行器已断开或离线" };
      }
      errMsg = err.message || "运行器请求失败，任务未执行";
      toast?.(errMsg, true);
      // 重新拉取历史，确保刚落盘的 failed 记录以及历史已验证产物完整可见
      try {
        const listRes = await looks.act("runs", { id: profile.id });
        if (alive && listRes?.items) runs = listRes.items;
        if (alive && listRes?.runner) runner = listRes.runner;
      } catch {
        /* 断网时保留当前已加载的历史记录 */
      }
      draw();
    }
  };

  draw();
  looks
    .projects()
    .then((rows) => {
      if (!alive) return;
      projects = (Array.isArray(rows) ? rows : []).filter((p) => !p.archived);
      draw();
    })
    .catch(() => {
      /* 拉不到项目列表时降级为仅模板试跑 */
    });
  refreshAll();

  return () => {
    alive = false;
    clearTimeout(pollTimer);
  };
}

const RP_MODE_LABEL = {
  "multi-frame": "多帧一致性核对",
  compare: "双结果对照",
  sequence: "首尾衔接序列",
};

const RP_ROLE_LABEL = {
  ref: "参考图",
  prompt: "条件说明",
  frame: "关键帧",
};

/** 只读 AI 配方对照视图（X04 recipeProof）：诚实展示证据与约束，绝不伪造假参数滑杆或假生成按钮。 */
export function mountRecipe(host, { profile, toast, onZoom }) {
  const rp = profile?.recipeProof;
  if (!rp) return () => {};
  const inputs = Array.isArray(rp.inputs) ? rp.inputs : [];
  const outputs = Array.isArray(rp.outputs) ? rp.outputs : [];
  const locks = Array.isArray(rp.locks) ? rp.locks : [];
  const freeVars = Array.isArray(rp.freeVars) ? rp.freeVars : [];
  const fail = rp.failureExample || null;
  const related = Array.isArray(rp.relatedAssets) ? rp.relatedAssets : [];
  const modeTxt = RP_MODE_LABEL[rp.mode] || rp.mode || "配方对照";
  /** 过滤界面上可能露出的内部协作术语（如「协调者生成核验」），保持面向创作者的自然表达。 */
  const cleanNote = (s) => String(s || "").replace(/由协调者(?:生成)?核验/g, "由本库实测核验").replace(/协调者/g, "本库");

  const zoomBtn = (url, label, cap, cls = "lk2-rp-thumb") =>
    url
      ? `<button type="button" class="${cls}" data-rp-zoom="${esc(url)}" data-rp-label="${esc(label)}" data-rp-cap="${esc(cap)}" aria-label="放大查看 ${esc(label)}"><img src="${esc(url)}" alt="${esc(label)}" loading="lazy"></button>`
      : "";

  host.innerHTML = `
    <div class="lk2-rp" data-rp-mode="${esc(rp.mode || "")}">
      <div class="lk2-rp-banner" role="note">
        <strong>只读配方对照 · 尚未接入在线 AI 生成运行器</strong>
        <span>${esc(modeTxt)} · 工具：${esc(rp.tool || "")}${rp.modelNote ? ` · ${esc(cleanNote(rp.modelNote))}` : ""}</span>
      </div>

      <section class="lk2-rp-sec">
        <span class="lk2-eyebrow">1. 参考输入与条件</span>
        <div class="lk2-rp-inputs">
          ${inputs
            .map(
              (it) => `<article class="lk2-rp-in-card">
                ${zoomBtn(it.imageUrl || it.posterUrl, it.label, `${RP_ROLE_LABEL[it.role] || it.role} · ${it.label}`)}
                <div class="lk2-rp-in-body">
                  <div class="lk2-rp-in-head">
                    <span class="lk2-tag">${esc(RP_ROLE_LABEL[it.role] || it.role)}</span>
                    <strong>${esc(it.label)}</strong>
                  </div>
                  ${it.text ? `<p>${esc(it.text)}</p>` : ""}
                </div>
              </article>`
            )
            .join("")}
        </div>
      </section>

      <section class="lk2-rp-sec">
        <span class="lk2-eyebrow">2. 多帧 / 多图输出核对（点图放大）</span>
        <div class="lk2-rp-outputs">
          ${outputs
            .map(
              (it) => `<figure class="lk2-rp-out-card">
                ${zoomBtn(it.imageUrl || it.posterUrl, it.label, `${it.label} · ${it.check}`)}
                <figcaption>
                  <strong>${esc(it.label)}</strong>
                  <span>${esc(it.check)}</span>
                </figcaption>
              </figure>`
            )
            .join("")}
        </div>
        ${rp.outputNote ? `<p class="lk2-meta-text lk2-rp-note">${esc(rp.outputNote)}</p>` : ""}
      </section>

      <section class="lk2-rp-sec">
        <span class="lk2-eyebrow">3. 锁定约束 vs 允许变化</span>
        <div class="lk2-rp-rules">
          <div class="lk2-tpl-box is-lock">
            <span class="lk2-eyebrow">锁定约束（${locks.length}）</span>
            <ul>${locks.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
          </div>
          <div class="lk2-tpl-box is-slot">
            <span class="lk2-eyebrow">允许变化（${freeVars.length}）</span>
            <ul>${freeVars.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
          </div>
        </div>
      </section>

      ${
        fail || related.length
          ? `<section class="lk2-rp-sec">
              <span class="lk2-eyebrow">4. 常见失败反例与关联实战案例</span>
              <div class="lk2-rp-bottom">
                ${
                  fail
                    ? `<figure class="lk2-rp-fail">
                        ${zoomBtn(fail.imageUrl || fail.posterUrl, "常见失败反例", fail.note)}
                        <figcaption>
                          <span class="lk2-rp-fail-tag">失败反例</span>
                          <p>${esc(fail.note)}</p>
                        </figcaption>
                      </figure>`
                    : ""
                }
                ${
                  related.length
                    ? `<div class="lk2-rp-related">
                        <strong>关联实战案例</strong>
                        <div class="lk2-btn-row">
                          ${related.map((r) => `<a class="lk2-btn lk2-btn-sm" href="#looks?id=${encodeURIComponent(r.id)}">${esc(r.name || r.id)}</a>`).join("")}
                        </div>
                      </div>`
                    : ""
                }
              </div>
            </section>`
          : ""
      }

      <div class="lk2-rp-foot">
        <button type="button" class="lk2-btn lk2-btn-sm lk2-btn-primary" data-rp="save">保存配方要求到作品</button>
      </div>
    </div>`;

  host.querySelectorAll("[data-rp-zoom]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const url = btn.dataset.rpZoom;
      if (url && typeof onZoom === "function") onZoom(url, btn.dataset.rpLabel || "", btn.dataset.rpCap || "");
    })
  );
  host.querySelector('[data-rp="save"]')?.addEventListener("click", () => {
    const btn = document.querySelector('.lk2-page [data-act="apply"]');
    if (btn) btn.click();
    else toast?.("当前页面未挂载「应用到作品」操作按钮");
  });

  return () => {};
}
