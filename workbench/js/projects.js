/**
 * 01 项目总览视图 + 新建项目向导 Modal。
 */
import { api, escapeHtml } from "./api.js";

function statusLabel(st) {
  const map = {
    created: ["已建档", ""],
    planned: ["已规划", ""],
    assembled: ["已装配", ""],
    previewed: ["已预览", ""],
    checked: ["门禁通过", "dot-pass"],
    rendered: ["已导出", "dot-pass"],
    awaiting_review: ["待验收", "dot-warn"],
    approved: ["已批准", "dot-pass"],
    revising: ["修订中", "dot-warn"],
    blocked: ["已阻塞", "dot-fail"],
  };
  return map[st] || [st || "未知", ""];
}

export async function renderProjectsView(container, ctx) {
  container.innerHTML = `<div class="loading-state">正在读取项目目录与工作室概览…</div>`;
  const [ov, projRes, bmRes, inbox] = await Promise.all([
    api.overview(), api.listProjects(), api.benchmark(), api.inbox().catch(() => ({ total: 0, projects: [] })),
  ]);
  const stats = ov.stats || {};
  const allProjects = projRes.projects || [];
  const benchmark = bmRes || { summary: {}, projects: [] };

  let viewMode = "gallery"; // gallery | benchmark
  let searchKw = "";
  let engineFilter = "all";
  let statusFilter = "active"; // active=未批准（需要处理）/ approved / all

  function renderBenchmarkPanel() {
    const s = benchmark.summary || {};
    const rows = benchmark.projects || [];
    const bc = benchmark.baselineComparison || {};
    return `
      <section class="panel" style="margin-bottom:14px">
        <div class="section-head" style="margin-bottom:6px">
          <h3 class="section-title">S4 质量优先 · 效率、缓存与配方复用基线（PRD §19.3）</h3>
          <span class="mono" style="font-size:11px;color:#71717A">中位墙钟 ${s.medianRenderWallSec ?? "—"}s · 最慢 ${s.maxRenderWallSec ?? "—"}s · 缓存 ${s.totalCacheValidEntries ?? 0}/${s.totalCacheEntries ?? 0} · 质量达标 ${s.qualityQualifiedCount ?? 0}/${s.projectCount ?? 0}</span>
        </div>
        <div class="section-sub">${escapeHtml(benchmark.policyNote || "")}（基线状态：${escapeHtml(bc.efficiencyClaim || "待评测")}）</div>
      </section>
      <div class="data-table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>项目 ID</th>
              <th>队列 / 模式</th>
              <th>引擎 / 驱动</th>
              <th>画幅</th>
              <th>导出版本</th>
              <th>最新导出墙钟</th>
              <th>缓存 (有效/总)</th>
              <th>配方 / 原创镜</th>
              <th>质量达标</th>
              <th>外部费用</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((r) => `
              <tr>
                <td>
                  <a href="#review/${escapeHtml(r.projectId)}" style="color:#18181B;font-weight:600;text-decoration:none" class="mono">${escapeHtml(r.projectId)}</a>
                  <div style="font-size:11px;color:#71717A">${escapeHtml(r.title)}</div>
                </td>
                <td class="mono">${escapeHtml(r.cohort || "—")} · ${escapeHtml(r.creativeMode || "—")}</td>
                <td class="mono">${escapeHtml(r.engine)} · ${escapeHtml(r.timingDriver)}</td>
                <td class="mono">${escapeHtml(r.aspect)}</td>
                <td class="mono">${r.exportCount} (${escapeHtml(r.latestExportVersion || "—")})</td>
                <td class="mono">${r.latestRenderWallSec !== null && r.latestRenderWallSec !== undefined ? `${r.latestRenderWallSec.toFixed(2)}s` : "—"}</td>
                <td class="mono">${r.cacheValidEntries}/${r.cacheEntries}</td>
                <td class="mono">${r.recipeShots} / ${r.originalShots}</td>
                <td class="mono">${r.qualityQualified === true ? "达标" : (r.qualityQualified === false ? "未过门禁" : "待审")}</td>
                <td class="mono">${r.externalSpend === "unknown" ? "unknown" : `${r.externalSpend} ${r.currency}`}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function draw() {
    const filtered = allProjects.filter((p) => {
      if (engineFilter !== "all" && p.engine !== engineFilter) return false;
      if (statusFilter === "active" && p.status === "approved") return false;
      if (statusFilter === "approved" && p.status !== "approved") return false;
      if (searchKw) {
        const hay = `${p.projectId} ${p.title} ${p.styleRef || ""}`.toLowerCase();
        if (!hay.includes(searchKw.toLowerCase())) return false;
      }
      return true;
    });

    container.innerHTML = `
      ${inbox.total ? `
        <section class="inbox-strip" aria-label="待你确认的修订">
          <div class="inbox-lead">
            <span class="inbox-count mono">${inbox.total}</span>
            <div>
              <div class="inbox-title">条修订待你确认</div>
              <div class="inbox-sub">Agent 已改好并导出新版本，进入并排对照逐条确认或退回</div>
            </div>
          </div>
          <div class="inbox-chips">
            ${inbox.projects.map((p) => `
              <button class="inbox-chip" data-inbox-pid="${escapeHtml(p.projectId)}" data-inbox-rev="${escapeHtml(p.items[0]?.revisionId || "")}">
                <span class="mono">${escapeHtml(p.projectId)}</span><strong>${p.count} 条</strong><span aria-hidden="true">→</span>
              </button>`).join("")}
          </div>
        </section>` : ""}
      <section class="kpi-strip">
        <div class="kpi-item">
          <div class="kpi-label">项目工程总数</div>
          <div class="kpi-num mono">${stats.projects ?? allProjects.length}</div>
          <div class="kpi-foot">兼容 HyperFrames 与 HTML 导演工程</div>
        </div>
        <div class="kpi-item">
          <div class="kpi-label">风格体系（L5 已批准 / 全部）</div>
          <div class="kpi-num mono">${stats.approvedStyles ?? 0}<span style="font-size:16px;font-weight:500;color:#71717A"> / ${stats.styles ?? 0}</span></div>
          <div class="kpi-foot">已批准版本受只读锁定保护</div>
        </div>
        <div class="kpi-item">
          <div class="kpi-label">标准化场景配方</div>
          <div class="kpi-num mono">${stats.recipes ?? 0}</div>
          <div class="kpi-foot">含跨画幅与 Schema 参数表单</div>
        </div>
        <div class="kpi-item">
          <div class="kpi-label">私有素材目录</div>
          <div class="kpi-num mono">${stats.media ?? 0}</div>
          <div class="kpi-foot">支持拖拽入库与自动探针索引</div>
        </div>
      </section>

      <div class="filter-bar">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <div class="segmented" id="proj-view-seg">
            <button data-v="gallery" class="${viewMode === "gallery" ? "active" : ""}">项目画廊</button>
            <button data-v="benchmark" class="${viewMode === "benchmark" ? "active" : ""}">效率与复用基线 (S4)</button>
          </div>
          ${viewMode === "gallery" ? `
            <input type="search" class="input filter-search" id="proj-search" placeholder="搜索项目 ID / 标题 / 风格…" value="${escapeHtml(searchKw)}">
            <div class="segmented" id="proj-status-seg">
              <button data-val="active" class="${statusFilter === "active" ? "active" : ""}">待处理 (${allProjects.filter((p) => p.status !== "approved").length})</button>
              <button data-val="approved" class="${statusFilter === "approved" ? "active" : ""}">已批准 (${allProjects.filter((p) => p.status === "approved").length})</button>
              <button data-val="all" class="${statusFilter === "all" ? "active" : ""}">全部</button>
            </div>
            <div class="segmented" id="proj-engine-seg">
              <button data-val="all" class="${engineFilter === "all" ? "active" : ""}">全部引擎</button>
              <button data-val="hyperframes" class="${engineFilter === "hyperframes" ? "active" : ""}">HyperFrames</button>
              <button data-val="html-director" class="${engineFilter === "html-director" ? "active" : ""}">HTML 导演</button>
            </div>
          ` : ""}
        </div>
        <span class="section-sub">点击任意项目进入暗箱审片或分镜编排</span>
      </div>

      ${viewMode === "benchmark" ? renderBenchmarkPanel() : `
      <section class="projects-grid">
        ${filtered.map((p) => {
          const [stText, stDot] = statusLabel(p.status);
          const del = p.delivery || {};
          const selectedCls = ctx.state.activeProjectId === p.projectId ? "is-selected" : "";
          return `
            <article class="project-card ${selectedCls}" data-pid="${escapeHtml(p.projectId)}">
              <div class="project-thumb" data-open-review="${escapeHtml(p.projectId)}">
                ${p.previewUrl
                  ? `<img src="${escapeHtml(p.previewUrl)}" alt="${escapeHtml(p.title)} 预览" loading="lazy">`
                  : `<div class="project-thumb-empty mono">${del.width || 1080}×${del.height || 1920} · ${p.hasHtmlPlayer ? "HTML 可播放" : "待渲染"}</div>`}
                <span class="project-thumb-tag mono">${escapeHtml(p.engine)}</span>
              </div>
              <div class="project-body">
                <div>
                  <div class="project-title">${escapeHtml(p.title)}</div>
                  <div class="project-id mono">${escapeHtml(p.projectId)}</div>
                </div>
                <div class="project-meta-row">
                  <span class="status-pill"><span class="status-dot ${stDot}"></span>${escapeHtml(stText)}</span>
                  <span class="mono" style="color:#71717A">${del.width || 1080}×${del.height || 1920} · ${del.fps || 30}fps</span>
                </div>
                <div class="project-meta-row" style="font-size:12px;color:#71717A">
                  <span>导出 ${p.exportCount || 0} 版${p.latestExport ? ` (${escapeHtml(p.latestExport.version)})` : ""}</span>
                  <span>${p.fixedFeedbackCount
                    ? `<strong style="color:var(--accent-crimson)">${p.fixedFeedbackCount} 条待你确认</strong>`
                    : p.openFeedbackCount ? `<strong style="color:var(--status-warn)">${p.openFeedbackCount} 条待改批注</strong>` : escapeHtml(p.styleRef || "独立风格")}</span>
                </div>
                <div class="project-actions">
                  <button class="btn btn-primary btn-sm" style="flex:1" data-open-review="${escapeHtml(p.projectId)}">审片对照</button>
                  <button class="btn btn-sm" style="flex:1" data-open-sb="${escapeHtml(p.projectId)}">分镜与脚本</button>
                </div>
              </div>
            </article>`;
        }).join("") || `<div class="empty-state">无匹配项目，请调整筛选条件或点击右上角新建项目。</div>`}
      </section>
      `}
    `;

    container.querySelectorAll("[data-inbox-pid]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ctx.state.reviewIntent = { pid: btn.dataset.inboxPid, revisionId: btn.dataset.inboxRev || null };
        ctx.navigate("review", btn.dataset.inboxPid);
      });
    });

    container.querySelectorAll("#proj-view-seg button").forEach((btn) => {
      btn.addEventListener("click", () => {
        viewMode = btn.dataset.v;
        draw();
      });
    });

    const searchInput = container.querySelector("#proj-search");
    if (searchInput) {
      let composing = false;
      let timer = null;
      const applySearch = (val) => {
        searchKw = val;
        draw();
        const again = container.querySelector("#proj-search");
        again?.focus();
        again?.setSelectionRange(searchKw.length, searchKw.length);
      };
      searchInput.addEventListener("compositionstart", () => { composing = true; });
      searchInput.addEventListener("compositionend", (e) => {
        composing = false;
        clearTimeout(timer);
        applySearch(e.target.value);
      });
      searchInput.addEventListener("input", (e) => {
        if (composing) return;
        const val = e.target.value;
        clearTimeout(timer);
        timer = setTimeout(() => applySearch(val), 180);
      });
    }

    container.querySelectorAll("#proj-status-seg button").forEach((btn) => {
      btn.addEventListener("click", () => {
        statusFilter = btn.dataset.val;
        draw();
      });
    });

    container.querySelectorAll("#proj-engine-seg button").forEach((btn) => {
      btn.addEventListener("click", () => {
        engineFilter = btn.dataset.val;
        draw();
      });
    });

    container.querySelectorAll("[data-open-review]").forEach((el) => {
      el.addEventListener("click", () => {
        ctx.selectProject(el.dataset.openReview);
        ctx.navigate("review", el.dataset.openReview);
      });
    });
    container.querySelectorAll("[data-open-sb]").forEach((el) => {
      el.addEventListener("click", () => {
        ctx.selectProject(el.dataset.openSb);
        ctx.navigate("storyboard", el.dataset.openSb);
      });
    });
  }

  draw();
}

export async function openNewProjectModal(ctx) {
  const stylesRes = await api.listStyles().catch(() => ({ styles: [] }));
  const styles = stylesRes.styles || [];
  const defaultId = `PROJECT-${new Date().toISOString().slice(5, 10).replace("-", "")}-${Math.floor(100 + Math.random() * 899)}`;

  const html = `
    <form id="new-proj-form" style="display:flex;flex-direction:column;gap:14px">
      <div class="form-grid-2">
        <div class="field">
          <label class="field-label">项目 ID <span class="field-hint">英文/数字/-</span></label>
          <input class="input mono" name="projectId" required value="${escapeHtml(defaultId)}">
        </div>
        <div class="field">
          <label class="field-label">项目名称</label>
          <input class="input" name="title" required placeholder="例如：跨境合规实操第二期">
        </div>
      </div>

      <div class="form-grid-3">
        <div class="field">
          <label class="field-label">画幅预设</label>
          <select class="select" name="aspect">
            <option value="1080x1920">9:16 竖屏 (1080×1920)</option>
            <option value="1920x1080" selected>16:9 横屏 (1920×1080)</option>
            <option value="1080x1080">1:1 方屏 (1080×1080)</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label">渲染引擎</label>
          <select class="select" name="engine">
            <option value="hyperframes">hyperframes（配方装配）</option>
            <option value="html-director">html-director（导演单页）</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label">主时间驱动</label>
          <select class="select" name="timingDriver">
            <option value="speech">speech（口播对齐）</option>
            <option value="music">music（音乐节拍）</option>
            <option value="action">action（动作节点）</option>
            <option value="visual">visual（纯粹视觉）</option>
          </select>
        </div>
      </div>

      <div class="form-grid-3">
        <div class="field">
          <label class="field-label">绑定风格规范</label>
          <select class="select" name="styleRef">
            <option value="">不预设（自动生成本地可编辑风格）</option>
            ${styles.map((s) => `<option value="${escapeHtml(s.ref)}">${escapeHtml(s.ref)} (${s.locked ? "L5 已批准" : "候选"})</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label class="field-label">音频交付策略</label>
          <select class="select" name="audioPolicy">
            <option value="required" selected>必需（口播/混音）</option>
            <option value="optional">可选</option>
            <option value="none">无音频（纯视觉）</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label">帧率 (fps)</label>
          <input class="input mono" type="number" name="fps" value="30" min="24" max="60">
        </div>
      </div>

      <div class="field">
        <label class="field-label">粘贴口播/旁白脚本 <span class="field-hint">将写入 inputs/script.txt</span></label>
        <textarea class="textarea" name="script" rows="5" placeholder="直接粘贴完整旁白脚本或分幕大纲…"></textarea>
      </div>

      <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:#52525B">
        <input type="checkbox" name="starter" checked>
        同时生成可编辑的初始分镜骨架（plan/storyboard.json）
      </label>

      <div id="new-proj-err" class="error-banner" hidden></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:6px">
        <button type="button" class="btn btn-ghost" id="np-cancel">取消</button>
        <button type="submit" class="btn btn-primary">创建并进入分镜编辑</button>
      </div>
    </form>
  `;

  ctx.openModal("新建视频项目", html);
  const form = document.getElementById("new-proj-form");
  const errBox = document.getElementById("new-proj-err");
  document.getElementById("np-cancel").addEventListener("click", () => ctx.closeModal());
  form.elements.timingDriver.addEventListener("change", (e) => {
    form.elements.audioPolicy.value = e.target.value === "speech" ? "required" : (e.target.value === "silent" || e.target.value === "visual" ? "none" : "optional");
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errBox.hidden = true;
    const fd = new FormData(form);
    const [w, h] = String(fd.get("aspect")).split("x").map(Number);
    try {
      const created = await api.createProject({
        projectId: String(fd.get("projectId") || "").trim(),
        title: String(fd.get("title") || "").trim(),
        width: w,
        height: h,
        fps: Number(fd.get("fps") || 30),
        engine: String(fd.get("engine")),
        timingDriver: String(fd.get("timingDriver")),
        audioPolicy: String(fd.get("audioPolicy") || "required"),
        styleRef: String(fd.get("styleRef") || ""),
        script: String(fd.get("script") || ""),
        createStarterStoryboard: form.elements.starter.checked,
      });
      const newPid = created.project.projectId;
      ctx.closeModal();
      ctx.toast(`项目 ${newPid} 已创建`);
      ctx.selectProject(newPid);
      ctx.navigate("storyboard", newPid);
    } catch (err) {
      errBox.textContent = err.message || "创建失败";
      errBox.hidden = false;
    }
  });
}
