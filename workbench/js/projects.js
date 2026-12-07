/**
 * 01 项目总览视图 + 新建项目向导 Modal。
 */
import { api, escapeHtml, getEngines } from "./api.js";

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

function fmtUsd(val) {
  if (val === "unknown" || val === null || val === undefined || Number.isNaN(Number(val))) {
    return val === "unknown" ? "unknown" : "—";
  }
  return `$${Number(val).toFixed(2)}`;
}

function fmtSec(sec) {
  if (sec === null || sec === undefined || Number.isNaN(Number(sec))) return "—";
  const n = Number(sec);
  if (n >= 120) return `${(n / 60).toFixed(1)}m`;
  return `${n.toFixed(1)}s`;
}

function projectActivityTs(p) {
  const iso = Date.parse(p?.updatedAt || p?.createdAt || "");
  if (!Number.isNaN(iso)) return iso;
  return Number(p?.mtime || 0) * 1000;
}

export async function renderProjectsView(container, ctx) {
  container.innerHTML = `<div class="loading-state">正在读取项目目录与工作室概览…</div>`;
  const [ovRes, projRes, bmRes, inboxRes, engRes] = await Promise.all([
    api.overview(), api.listProjects(), api.benchmark(), api.inbox().catch(() => ({ total: 0, projects: [] })),
    getEngines().catch(() => ({ engines: [] })),
  ]);
  const engineList = engRes.engines || [];
  let stats = ovRes.stats || {};
  let allProjects = projRes.projects || [];
  const benchmark = bmRes || { summary: {}, projects: [] };
  let inbox = inboxRes || { total: 0, projects: [] };

  let viewMode = "gallery"; // gallery | benchmark | ledger
  let searchKw = "";
  let engineFilter = "all";
  let statusFilter = "active"; // active(排除已批准和已归档) | approved(未归档) | archived | all
  let sortBy = "updated"; // updated | feedback | exports | id
  let ledgerData = null;
  let ledgerLoading = false;
  let ledgerError = "";
  let ledgerSeq = 0;

  async function reloadProjects() {
    const [ov, pr, ib] = await Promise.all([
      api.overview().catch(() => ({ stats })),
      api.listProjects(),
      api.inbox().catch(() => inbox),
    ]);
    stats = ov.stats || stats;
    allProjects = pr.projects || [];
    inbox = ib || inbox;
    ctx.state.projectsCache = allProjects;
    if (ctx.state.activeProjectId) {
      ctx.selectProject(ctx.state.activeProjectId);
    }
  }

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

  function renderLedgerInnerHtml() {
    if (ledgerLoading && !ledgerData) {
      return `<div class="panel loading-state">正在聚合跨项目成本与运行账本…</div>`;
    }
    if (ledgerError && !ledgerData) {
      return `
        <div class="panel">
          <div class="error-banner">${escapeHtml(ledgerError)}</div>
          <button type="button" class="btn btn-sm" id="ledger-retry">重新加载</button>
        </div>
      `;
    }
    const data = ledgerData || { summary: {}, projects: [], recentRevisions: [] };
    const s = data.summary || {};
    const projRows = data.projects || [];
    const revRows = data.recentRevisions || [];

    return `
      <section class="ledger-grid">
        <div class="kpi-item ledger-kpi">
          <div class="kpi-label">项目与归档数</div>
          <div class="kpi-num mono">${s.totalProjects ?? 0}</div>
          <div class="kpi-foot">活跃 ${s.activeProjects ?? 0} · 已批准 ${s.approvedProjects ?? 0} · 已归档 ${s.archivedProjects ?? 0}</div>
        </div>
        <div class="kpi-item ledger-kpi">
          <div class="kpi-label">Agent 累计花费与耗时</div>
          <div class="kpi-num mono">${fmtUsd(s.totalCostUsd ?? 0)}</div>
          <div class="kpi-foot">累计耗时 ${fmtSec(s.totalWallSec ?? 0)}${s.unknownCostRevisions ? ` · ${s.unknownCostRevisions} 轮未知费用` : ""}</div>
        </div>
        <div class="kpi-item ledger-kpi">
          <div class="kpi-label">修订与交付总产出</div>
          <div class="kpi-num mono">${s.totalDeliverables ?? 0}<span style="font-size:15px;font-weight:500;color:#71717A"> 交付 / ${s.totalRevisions ?? 0} 修订</span></div>
          <div class="kpi-foot">导出 ${s.totalExports ?? 0} 版 · 待改批注 ${s.openFeedbackCount ?? 0} · 待确认 ${s.fixedFeedbackCount ?? 0}</div>
        </div>
        <div class="kpi-item ledger-kpi">
          <div class="kpi-label">后台任务成功率</div>
          <div class="kpi-num mono">${s.jobSuccessRate !== null && s.jobSuccessRate !== undefined ? `${s.jobSuccessRate}%` : "—"}</div>
          <div class="kpi-foot">成功 ${s.jobsSucceeded ?? 0} / 总 ${s.jobsTotal ?? 0} · 失败 ${s.jobsFailed ?? 0}${s.jobsRunning ? ` · 运行中 ${s.jobsRunning}` : ""}</div>
        </div>
      </section>

      <section class="ledger-section">
        <div class="section-head" style="margin-bottom:10px">
          <div>
            <h3 class="section-title">分项目成本与交付明细 (${projRows.length})</h3>
            <div class="section-sub">点击项目 ID 直接进入暗箱审片与版本对照</div>
          </div>
          <button type="button" class="btn btn-xs" id="ledger-refresh">${ledgerLoading ? "刷新中…" : "刷新账本"}</button>
        </div>
        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>项目 ID</th>
                <th>状态</th>
                <th>导出 / 交付</th>
                <th>修订轮次</th>
                <th>Agent 花费</th>
                <th>待改 / 待确认批注</th>
              </tr>
            </thead>
            <tbody>
              ${projRows.map((r) => {
                const [stText, stDot] = statusLabel(r.status);
                return `
                  <tr>
                    <td>
                      <a href="#review/${escapeHtml(r.projectId)}" data-ledger-review="${escapeHtml(r.projectId)}" class="mono" style="color:var(--ink-primary);font-weight:600;text-decoration:none">${escapeHtml(r.projectId)}</a>
                      <div style="font-size:11px;color:var(--ink-muted)">${escapeHtml(r.title || r.projectId)}</div>
                    </td>
                    <td>
                      <span class="status-pill"><span class="status-dot ${stDot}"></span>${escapeHtml(stText)}</span>
                      ${r.archived ? `<span class="tag tag-archived" style="margin-left:4px">已归档</span>` : ""}
                    </td>
                    <td class="mono">${r.exportCount ?? 0} 版 / ${r.deliverableCount ?? 0} 交付</td>
                    <td class="mono">${r.revisionCount ?? 0} 轮${r.wallSec ? ` (${fmtSec(r.wallSec)})` : ""}</td>
                    <td class="mono">${fmtUsd(r.costUsd ?? 0)}${r.unknownCostRevisions ? ` <span style="color:var(--ink-muted);font-size:11px">(+${r.unknownCostRevisions}未知)</span>` : ""}</td>
                    <td class="mono">
                      ${r.openFeedbackCount ? `<span style="color:var(--status-warn);font-weight:600">${r.openFeedbackCount} 待改</span>` : `0 待改`}
                      · ${r.fixedFeedbackCount ? `<span style="color:var(--accent-crimson);font-weight:600">${r.fixedFeedbackCount} 待确认</span>` : `0 待确认`}
                    </td>
                  </tr>
                `;
              }).join("") || `<tr><td colspan="6" class="empty-state">暂无项目账本记录</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>

      <section class="ledger-section">
        <div class="section-head" style="margin-bottom:10px">
          <h3 class="section-title">最近修订成本明细 (${revRows.length})</h3>
          <span class="section-sub">按启动时间倒序展示最近 20 条 Agent 修订记录</span>
        </div>
        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>REV ID</th>
                <th>项目</th>
                <th>模型</th>
                <th>状态</th>
                <th>花费 USD</th>
                <th>耗时</th>
                <th>版本变更</th>
              </tr>
            </thead>
            <tbody>
              ${revRows.map((rv) => `
                <tr>
                  <td class="mono" style="font-weight:600">${escapeHtml(rv.revisionId || "—")}</td>
                  <td>
                    <a href="#review/${escapeHtml(rv.projectId)}" data-ledger-review="${escapeHtml(rv.projectId)}" class="mono" style="color:var(--ink-primary);text-decoration:none">${escapeHtml(rv.projectId || "—")}</a>
                    ${rv.projectTitle ? `<div style="font-size:11px;color:var(--ink-muted)">${escapeHtml(rv.projectTitle)}</div>` : ""}
                  </td>
                  <td class="mono">${escapeHtml(rv.model || "default")}</td>
                  <td class="mono">${escapeHtml(rv.status || "—")}</td>
                  <td class="mono">${fmtUsd(rv.costUsd)}</td>
                  <td class="mono">${fmtSec(rv.wallSec)}</td>
                  <td class="mono">${escapeHtml(rv.fromVersion || "—")} → ${escapeHtml(rv.toVersion || "—")}</td>
                </tr>
              `).join("") || `<tr><td colspan="7" class="empty-state">暂无 Agent 修订流水记录</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function updateLedgerHost() {
    const host = container.querySelector("#proj-ledger-host");
    if (!host) return;
    host.innerHTML = renderLedgerInnerHtml();
    host.querySelector("#ledger-refresh")?.addEventListener("click", () => loadLedger(true));
    host.querySelector("#ledger-retry")?.addEventListener("click", () => loadLedger(true));
    host.querySelectorAll("[data-ledger-review]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        const targetPid = el.dataset.ledgerReview;
        ctx.selectProject(targetPid);
        ctx.navigate("review", targetPid);
      });
    });
  }

  async function loadLedger(force = false) {
    if (ledgerLoading && !force) return;
    const mySeq = ++ledgerSeq;
    ledgerLoading = true;
    ledgerError = "";
    updateLedgerHost();
    try {
      const res = await api.ledger();
      if (mySeq !== ledgerSeq || viewMode !== "ledger") return;
      ledgerData = res;
    } catch (err) {
      if (mySeq !== ledgerSeq || viewMode !== "ledger") return;
      ledgerError = err.message || "账本数据加载失败";
    } finally {
      if (mySeq === ledgerSeq) {
        ledgerLoading = false;
        if (viewMode === "ledger") updateLedgerHost();
      }
    }
  }

  function openCloneModal(p) {
    const pid = p.projectId;
    ctx.openModal(`克隆项目 · ${pid}`, `
      <form id="clone-proj-form" style="display:flex;flex-direction:column;gap:14px">
        <div class="form-grid-2">
          <div class="field">
            <label class="field-label">新项目 ID <span class="field-hint">字母/数字/-/_</span></label>
            <input class="input mono" name="newProjectId" required value="${escapeHtml(`${pid}-COPY`)}">
          </div>
          <div class="field">
            <label class="field-label">新项目标题</label>
            <input class="input" name="title" value="${escapeHtml(`${p.title || pid}（副本）`)}">
          </div>
        </div>
        <label class="agent-check">
          <input type="checkbox" name="includeAssets" checked>
          复制私有素材目录 (assets/)；不勾选则生成空素材索引
        </label>
        <div class="agent-guard">仅复制脚本、分镜与风格设计资产，自动剥离旧版成片、审片批注与审批锁定状态。</div>
        <div id="clone-proj-err" class="error-banner" hidden></div>
        <div style="display:flex;justify-content:flex-end;gap:8px">
          <button type="button" class="btn btn-sm btn-ghost" id="clone-cancel">取消</button>
          <button type="submit" class="btn btn-sm btn-primary" id="clone-submit">确认克隆</button>
        </div>
      </form>
    `);
    const form = document.getElementById("clone-proj-form");
    const errBox = document.getElementById("clone-proj-err");
    document.getElementById("clone-cancel").addEventListener("click", () => ctx.closeModal());
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errBox.hidden = true;
      const btn = document.getElementById("clone-submit");
      btn.disabled = true;
      const fd = new FormData(form);
      const newProjectId = String(fd.get("newProjectId") || "").trim();
      const title = String(fd.get("title") || "").trim();
      const includeAssets = form.elements.includeAssets.checked;
      try {
        const res = await api.cloneProject(pid, { newProjectId, title, includeAssets });
        const createdPid = res.projectId || newProjectId;
        ctx.closeModal();
        await reloadProjects();
        ctx.selectProject(createdPid);
        if (statusFilter === "approved" || statusFilter === "archived") {
          statusFilter = "active";
        }
        ctx.toast(`已克隆项目 ${createdPid}`);
        draw();
      } catch (err) {
        btn.disabled = false;
        errBox.textContent = err.message || "克隆项目失败";
        errBox.hidden = false;
      }
    });
  }

  function openMetaModal(p) {
    const pid = p.projectId;
    const tagsStr = Array.isArray(p.tags) ? p.tags.join(", ") : "";
    ctx.openModal(`编辑项目标签与标题 · ${pid}`, `
      <form id="meta-proj-form" style="display:flex;flex-direction:column;gap:14px">
        <div class="field">
          <label class="field-label">项目标题 <span class="field-hint">1–120 字</span></label>
          <input class="input" name="title" required maxlength="120" value="${escapeHtml(p.title || pid)}">
        </div>
        <div class="field">
          <label class="field-label">标签 (tags) <span class="field-hint">逗号分隔，最多 12 项</span></label>
          <input class="input" name="tags" placeholder="例如：跨境合规, 竖屏口播, 模板" value="${escapeHtml(tagsStr)}">
        </div>
        <div class="field">
          <label class="field-label">项目备注 (notes) <span class="field-hint">≤ 500 字</span></label>
          <textarea class="textarea" name="notes" rows="3" maxlength="500" placeholder="记录受众、客户要求或复用说明…">${escapeHtml(p.notes || "")}</textarea>
        </div>
        <div id="meta-proj-err" class="error-banner" hidden></div>
        <div style="display:flex;justify-content:flex-end;gap:8px">
          <button type="button" class="btn btn-sm btn-ghost" id="meta-cancel">取消</button>
          <button type="submit" class="btn btn-sm btn-primary" id="meta-submit">保存修改</button>
        </div>
      </form>
    `);
    const form = document.getElementById("meta-proj-form");
    const errBox = document.getElementById("meta-proj-err");
    document.getElementById("meta-cancel").addEventListener("click", () => ctx.closeModal());
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      errBox.hidden = true;
      const btn = document.getElementById("meta-submit");
      btn.disabled = true;
      const fd = new FormData(form);
      const title = String(fd.get("title") || "").trim();
      const rawTags = String(fd.get("tags") || "");
      const tags = rawTags.split(/[,，]/).map((s) => s.trim()).filter(Boolean);
      const notes = String(fd.get("notes") || "");
      try {
        await api.updateProjectMeta(pid, { title, tags, notes });
        ctx.closeModal();
        await reloadProjects();
        ctx.toast(`已更新 ${pid} 标签与信息`);
        draw();
      } catch (err) {
        btn.disabled = false;
        errBox.textContent = err.message || "保存失败";
        errBox.hidden = false;
      }
    });
  }

  function draw() {
    const filtered = allProjects.filter((p) => {
      if (engineFilter !== "all" && p.engine !== engineFilter) return false;
      const isArchived = Boolean(p.archived);
      if (statusFilter === "active" && (p.status === "approved" || isArchived)) return false;
      if (statusFilter === "approved" && (p.status !== "approved" || isArchived)) return false;
      if (statusFilter === "archived" && !isArchived) return false;
      if (searchKw) {
        const hay = [
          p.projectId,
          p.title,
          p.styleRef,
          p.notes,
          ...(Array.isArray(p.tags) ? p.tags : []),
        ].filter(Boolean).join(" ").toLowerCase();
        if (!hay.includes(searchKw.toLowerCase())) return false;
      }
      return true;
    }).sort((a, b) => {
      if (sortBy === "id") {
        return String(a.projectId).localeCompare(String(b.projectId));
      }
      if (sortBy === "exports") {
        const diff = (b.exportCount || 0) - (a.exportCount || 0);
        if (diff !== 0) return diff;
      } else if (sortBy === "feedback") {
        const aFb = (a.fixedFeedbackCount || 0) * 100 + (a.openFeedbackCount || 0);
        const bFb = (b.fixedFeedbackCount || 0) * 100 + (b.openFeedbackCount || 0);
        if (bFb !== aFb) return bFb - aFb;
      }
      const tsDiff = projectActivityTs(b) - projectActivityTs(a);
      if (tsDiff !== 0) return tsDiff;
      return String(a.projectId).localeCompare(String(b.projectId));
    });

    const activeCnt = allProjects.filter((p) => p.status !== "approved" && !p.archived).length;
    const approvedCnt = allProjects.filter((p) => p.status === "approved" && !p.archived).length;
    const archivedCnt = allProjects.filter((p) => Boolean(p.archived)).length;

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
            <button data-v="ledger" class="${viewMode === "ledger" ? "active" : ""}">成本与运行账本 (W4)</button>
          </div>
          ${viewMode === "gallery" ? `
            <input type="search" class="input filter-search" id="proj-search" placeholder="搜索项目 ID / 标题 / 标签…" value="${escapeHtml(searchKw)}">
            <div class="segmented" id="proj-status-seg">
              <button data-val="active" class="${statusFilter === "active" ? "active" : ""}">待处理 (${activeCnt})</button>
              <button data-val="approved" class="${statusFilter === "approved" ? "active" : ""}">已批准 (${approvedCnt})</button>
              <button data-val="archived" class="${statusFilter === "archived" ? "active" : ""}">已归档 (${archivedCnt})</button>
              <button data-val="all" class="${statusFilter === "all" ? "active" : ""}">全部</button>
            </div>
            <div class="segmented" id="proj-engine-seg">
              <button data-val="all" class="${engineFilter === "all" ? "active" : ""}">全部引擎</button>
              ${engineList.map((e) => `<button data-val="${escapeHtml(e.id)}" class="${engineFilter === e.id ? "active" : ""}">${escapeHtml(e.label)}</button>`).join("")}
            </div>
            <select class="select" id="proj-sort-select" aria-label="项目排序" style="width:auto">
              <option value="updated" ${sortBy === "updated" ? "selected" : ""}>排序：最近活跃</option>
              <option value="feedback" ${sortBy === "feedback" ? "selected" : ""}>排序：待改/待确认批注优先</option>
              <option value="exports" ${sortBy === "exports" ? "selected" : ""}>排序：导出版本多</option>
              <option value="id" ${sortBy === "id" ? "selected" : ""}>排序：项目 ID</option>
            </select>
          ` : ""}
        </div>
        <span class="section-sub">${viewMode === "ledger" ? "跨项目修订成本、交付产出与后台任务可观测性" : "点击任意项目进入暗箱审片或分镜编排"}</span>
      </div>

      ${viewMode === "benchmark" ? renderBenchmarkPanel() : viewMode === "ledger" ? `<div id="proj-ledger-host">${renderLedgerInnerHtml()}</div>` : `
      <section class="projects-grid">
        ${filtered.map((p) => {
          const [stText, stDot] = statusLabel(p.status);
          const del = p.delivery || {};
          const selectedCls = ctx.state.activeProjectId === p.projectId ? "is-selected" : "";
          const archivedCls = p.archived ? "is-archived" : "";
          const tags = Array.isArray(p.tags) ? p.tags : [];
          return `
            <article class="project-card ${selectedCls} ${archivedCls}" data-pid="${escapeHtml(p.projectId)}">
              <div class="project-thumb" data-open-review="${escapeHtml(p.projectId)}">
                ${p.previewUrl
                  ? `<img src="${escapeHtml(p.previewUrl)}" alt="${escapeHtml(p.title)} 预览" loading="lazy">`
                  : `<div class="project-thumb-empty mono">${del.width || 1080}×${del.height || 1920} · ${p.hasHtmlPlayer ? "HTML 可播放" : "待渲染"}</div>`}
                <span class="project-thumb-tag mono">${escapeHtml(p.engine)}</span>
              </div>
              <div class="project-body">
                <div>
                  <div class="project-title" title="${escapeHtml(p.notes || "")}">${escapeHtml(p.title)}</div>
                  <div class="project-id mono">${escapeHtml(p.projectId)}${p.clonedFrom ? ` · 克隆自 ${escapeHtml(p.clonedFrom)}` : ""}</div>
                </div>
                ${(tags.length || p.archived) ? `
                  <div class="project-tags">
                    ${p.archived ? `<span class="tag tag-archived">已归档</span>` : ""}
                    ${tags.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("")}
                  </div>
                ` : ""}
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
                <div class="project-manage-row">
                  <button type="button" class="btn btn-xs btn-ghost" data-clone-pid="${escapeHtml(p.projectId)}">克隆</button>
                  <button type="button" class="btn btn-xs btn-ghost" data-archive-pid="${escapeHtml(p.projectId)}">${p.archived ? "恢复" : "归档"}</button>
                  <button type="button" class="btn btn-xs btn-ghost" data-meta-pid="${escapeHtml(p.projectId)}">标签/标题</button>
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
        if (viewMode === "ledger") {
          loadLedger(!ledgerData);
        }
      });
    });

    if (viewMode === "ledger") {
      updateLedgerHost();
    }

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

    container.querySelector("#proj-sort-select")?.addEventListener("change", (e) => {
      sortBy = e.target.value;
      draw();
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

    container.querySelectorAll("[data-clone-pid]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const proj = allProjects.find((x) => x.projectId === btn.dataset.clonePid);
        if (proj) openCloneModal(proj);
      });
    });
    container.querySelectorAll("[data-archive-pid]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const proj = allProjects.find((x) => x.projectId === btn.dataset.archivePid);
        if (!proj) return;
        btn.disabled = true;
        const nextArchived = !Boolean(proj.archived);
        try {
          await api.updateProjectMeta(proj.projectId, { archived: nextArchived });
          await reloadProjects();
          ctx.toast(`${nextArchived ? "已归档" : "已恢复"}项目 ${proj.projectId}`);
          draw();
        } catch (err) {
          btn.disabled = false;
          ctx.toast(err.message || "更新归档状态失败", true);
        }
      });
    });
    container.querySelectorAll("[data-meta-pid]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const proj = allProjects.find((x) => x.projectId === btn.dataset.metaPid);
        if (proj) openMetaModal(proj);
      });
    });
  }

  draw();
}

export async function openNewProjectModal(ctx) {
  const [stylesRes, engRes] = await Promise.all([
    api.listStyles().catch(() => ({ styles: [] })),
    getEngines().catch(() => ({ engines: [{ id: "hyperframes", label: "HyperFrames", description: "默认引擎" }], default: "hyperframes" })),
  ]);
  const styles = stylesRes.styles || [];
  const engineList = engRes.engines || [];
  const engineDefault = engRes.default || "hyperframes";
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
            ${engineList.map((e) => `<option value="${escapeHtml(e.id)}" title="${escapeHtml(e.description)}"${e.id === engineDefault ? " selected" : ""}>${escapeHtml(e.label)}</option>`).join("")}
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
