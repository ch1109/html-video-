/**
 * 高级功能 · 作品管理（原 01 项目总览）+ 新建项目向导 Modal。
 * S15：界面文字用大白话（版本「第 N 版」、风格中文名、画幅说法），项目编号、引擎名只放悬停提示。
 */
import { api, escapeHtml, getEngines } from "./api.js";
import { ver, aspectName } from "./words.js";

function statusLabel(st) {
  const map = {
    created: ["刚建好", ""],
    preflight: ["准备中", ""],
    timing_ready: ["口播已对齐", ""],
    planned: ["已排好时间", ""],
    assets_ready: ["素材齐了", ""],
    implemented: ["画面做好了", ""],
    previewed: ["画面做好了", ""],
    checked: ["检查通过", "dot-pass"],
    rendered: ["已出片", "dot-pass"],
    awaiting_review: ["等你看", "dot-warn"],
    approved: ["已验收", "dot-pass"],
    revising: ["修改中", "dot-warn"],
    needs_review: ["要你看一下", "dot-warn"],
    failed: ["出错了", "dot-fail"],
    blocked: ["卡住了", "dot-fail"],
  };
  return map[st] || [st || "未知", ""];
}

/** S14-T4.3：没有任何一轮记到费用时显示「未采集」，不把「不知道」写成 $0.00。 */
function fmtUsd(val, knownCount = 1) {
  if (!knownCount) return "未采集";
  if (val === "unknown" || val === null || val === undefined || Number.isNaN(Number(val))) {
    return val === "unknown" ? "未知" : "—";
  }
  return `$${Number(val).toFixed(2)}`;
}

/** S14-T4.2：标杆与测试——打了标杆 / 测试 / 样例标签的；其余是「我的作品」（归档的在「我的作品 › 已归档」里，可恢复）。 */
function isBench(p) {
  const tags = Array.isArray(p.tags) ? p.tags : [];
  return tags.some((t) => /标杆|测试|样例/.test(t));
}

/** 卡片只给一个按状态决定的主按钮。 */
function primaryAction(p) {
  const v = p.latestExport?.version;
  if (p.fixedFeedbackCount) return { label: `确认 ${p.fixedFeedbackCount} 处修订`, act: "inbox" };
  if (isBench(p)) return { label: "用它开始新片", act: "clone" };
  if (!p.exportCount) return { label: p.hasStoryboard ? "继续分镜" : "写分镜", act: "sb" };
  if (p.status === "approved") return { label: `看成片${v ? `（${ver(v)}）` : ""}`, act: "review" };
  if (p.openFeedbackCount) return { label: `${p.openFeedbackCount} 条意见待 Agent 改`, act: "review" };
  return { label: v ? `看${ver(v)}` : "看成片", act: "review" };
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
  const [ovRes, projRes, bmRes, inboxRes, engRes, styleRes] = await Promise.all([
    api.overview(), api.listProjects(), api.benchmark(), api.inbox().catch(() => ({ total: 0, projects: [] })),
    getEngines().catch(() => ({ engines: [] })),
    api.listStyles().catch(() => ({ styles: [] })),
  ]);
  const engineList = engRes.engines || [];
  const engineLabel = (id) => (engineList.find((e) => e.id === id) || {}).label || id || "";
  // 和其他数据一起取回再画，避免第一遍画完又整页重画（正在点的按钮会被换掉）
  const styleNames = {};
  for (const st of styleRes.styles || []) if (st.displayName) styleNames[st.id] = st.displayName;
  const styleLabelOf = (p) => {
    const id = p.styleId || String(p.styleRef || "").split("@")[0];
    return id ? (styleNames[id] || id) : "独立风格";
  };
  let stats = ovRes.stats || {};
  let allProjects = projRes.projects || [];
  const benchmark = bmRes || { summary: {}, projects: [] };
  let inbox = inboxRes || { total: 0, projects: [] };

  let viewMode = "gallery"; // gallery | analytics
  let shelf = "mine"; // mine 我的作品 | bench 标杆与测试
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
          <div class="kpi-num mono">${fmtUsd(s.totalCostUsd ?? 0, (s.totalRevisions ?? 0) - (s.unknownCostRevisions ?? 0))}</div>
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
                    <td class="mono">${fmtUsd(r.costUsd ?? 0, (r.revisionCount ?? 0) - (r.unknownCostRevisions ?? 0))}${r.unknownCostRevisions ? ` <span style="color:var(--ink-muted);font-size:11px">(+${r.unknownCostRevisions}未知)</span>` : ""}</td>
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
      if (mySeq !== ledgerSeq || viewMode !== "analytics") return;
      ledgerData = res;
    } catch (err) {
      if (mySeq !== ledgerSeq || viewMode !== "analytics") return;
      ledgerError = err.message || "账本数据加载失败";
    } finally {
      if (mySeq === ledgerSeq) {
        ledgerLoading = false;
        if (viewMode === "analytics") updateLedgerHost();
      }
    }
  }

  // 「更多」菜单：点外面或按 Esc 收起，同一时间只开一个
  const closeMenus = (except) => container.querySelectorAll(".more-menu[open]").forEach((d) => { if (d !== except) d.open = false; });
  container.addEventListener("toggle", (e) => { if (e.target.matches?.(".more-menu") && e.target.open) closeMenus(e.target); }, true);
  if (window.__avsMoreMenuClose) document.removeEventListener("click", window.__avsMoreMenuClose);
  window.__avsMoreMenuClose = (e) => { if (!e.target.closest?.(".more-menu")) closeMenus(null); };
  document.addEventListener("click", window.__avsMoreMenuClose);
  container.addEventListener("keydown", (e) => {
    const d = e.target.closest?.(".more-menu[open]");
    if (e.key === "Escape" && d) { d.open = false; d.querySelector("summary")?.focus(); }
  });

  const { openCloneModal, openMetaModal } = projectForms(ctx, async createdPid=>{
    await reloadProjects();
    if(createdPid){ctx.selectProject(createdPid);shelf="mine";viewMode="gallery";statusFilter="active";}
    draw();
  });

  function draw() {
    const filtered = allProjects.filter((p) => {
      if (engineFilter !== "all" && p.engine !== engineFilter) return false;
      if ((shelf === "bench") !== isBench(p)) return false;
      if (shelf === "mine" && statusFilter === "active" && (p.status === "approved" || p.archived)) return false;
      if (shelf === "mine" && statusFilter === "approved" && (p.status !== "approved" || p.archived)) return false;
      if (shelf === "mine" && statusFilter === "archived" && !p.archived) return false;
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

    const mine = allProjects.filter((p) => !isBench(p));
    const activeCnt = mine.filter((p) => p.status !== "approved" && !p.archived).length;
    const approvedCnt = mine.filter((p) => p.status === "approved" && !p.archived).length;
    const archivedCnt = mine.filter((p) => p.archived).length;
    const benchCnt = allProjects.length - mine.length;
    const titleOf = (pid) => allProjects.find((x) => x.projectId === pid)?.title || pid;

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
              <button class="inbox-chip inbox-chip--rich" data-inbox-pid="${escapeHtml(p.projectId)}" data-inbox-rev="${escapeHtml(p.items[0]?.revisionId || "")}">
                <span class="inbox-chip-title">${escapeHtml(titleOf(p.projectId))}</span>
                <span class="inbox-chip-sum">${escapeHtml(String(p.items[0]?.comment || "").slice(0, 46))}${String(p.items[0]?.comment || "").length > 46 ? "…" : ""}</span>
                <span class="inbox-chip-foot"><strong>${p.count} 处</strong>${p.items[0]?.fixedIn ? ` · 新版是${escapeHtml(ver(p.items[0].fixedIn))}` : ""} · 进入对照 →</span>
              </button>`).join("")}
          </div>
        </section>` : ""}
      <div class="filter-bar">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <div class="segmented" id="proj-view-seg">
            <button data-v="gallery" data-shelf="mine" class="${viewMode === "gallery" && shelf === "mine" ? "active" : ""}">我的作品 (${mine.length})</button>
            <button data-v="gallery" data-shelf="bench" class="${viewMode === "gallery" && shelf === "bench" ? "active" : ""}">标杆与测试 (${benchCnt})</button>
            <button data-v="analytics" class="${viewMode === "analytics" ? "active" : ""}">运行分析</button>
          </div>
          ${viewMode === "gallery" ? `
            <input type="search" class="input filter-search" id="proj-search" placeholder="搜索片名 / 标签…" value="${escapeHtml(searchKw)}">
            ${shelf === "mine" ? `
            <div class="segmented" id="proj-status-seg">
              <button data-val="active" class="${statusFilter === "active" ? "active" : ""}">进行中 (${activeCnt})</button>
              <button data-val="approved" class="${statusFilter === "approved" ? "active" : ""}">已验收 (${approvedCnt})</button>
              <button data-val="archived" class="${statusFilter === "archived" ? "active" : ""}" title="归档的视频在这里，点「更多 › 恢复」放回">已归档 (${archivedCnt})</button>
              <button data-val="all" class="${statusFilter === "all" ? "active" : ""}">全部</button>
            </div>` : ""}
            <select class="select" id="proj-engine-select" aria-label="按引擎筛选" style="width:auto">
              <option value="all">全部制作方式</option>
              ${engineList.map((e) => `<option value="${escapeHtml(e.id)}" ${engineFilter === e.id ? "selected" : ""}>${escapeHtml(e.label)}</option>`).join("")}
            </select>
            <select class="select" id="proj-sort-select" aria-label="项目排序" style="width:auto">
              <option value="updated" ${sortBy === "updated" ? "selected" : ""}>排序：最近活跃</option>
              <option value="feedback" ${sortBy === "feedback" ? "selected" : ""}>排序：待改/待确认批注优先</option>
              <option value="exports" ${sortBy === "exports" ? "selected" : ""}>排序：导出版本多</option>
              <option value="id" ${sortBy === "id" ? "selected" : ""}>排序：项目 ID</option>
            </select>
          ` : ""}
        </div>
        <span class="section-sub">${viewMode === "analytics" ? "渲染耗时、缓存复用、修订成本与后台任务" : (shelf === "bench" ? "标杆和测试片：用来参考风格，或者复制一份开新片" : (statusFilter === "archived" ? "归档的视频：点「更多 › 恢复」放回进行中" : "每张卡只有一个主按钮：现在最该做的那件事"))}</span>
      </div>

      ${viewMode === "analytics" ? `
        <p class="analytics-scope">统计范围：账本只统计有 <span class="mono">project.json</span> 的项目（${allProjects.filter((p) => !p.inferred).length} 个）；另有 ${allProjects.filter((p) => p.inferred).length} 个早期导演手工项目没有运行记录，不计入。费用只在 Agent 回报时记录，没记到的显示「未采集」而不是 $0.00。</p>
        <div id="proj-ledger-host">${renderLedgerInnerHtml()}</div>
        <details class="analytics-more"><summary>渲染效率与配方复用基线（S4）</summary>${renderBenchmarkPanel()}</details>` : `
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
                  : `<div class="project-thumb-empty">${escapeHtml(aspectName(del.width || 1080, del.height || 1920))} · ${p.hasHtmlPlayer ? "网页可预览" : "还没出片"}</div>`}
              </div>
              <div class="project-body">
                <div>
                  <div class="project-title" title="${escapeHtml(p.notes || "")}">${escapeHtml(p.title || p.projectId)}</div>
                  <div class="project-id" title="${escapeHtml(p.projectId)} · ${escapeHtml(engineLabel(p.engine))}">${p.clonedFrom ? `复制自「${escapeHtml(allProjects.find((x) => x.projectId === p.clonedFrom)?.title || p.clonedFrom)}」` : escapeHtml(engineLabel(p.engine))}</div>
                </div>
                ${(tags.length || p.archived) ? `
                  <div class="project-tags">
                    ${p.archived ? `<span class="tag tag-archived">已归档</span>` : ""}
                    ${tags.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("")}
                  </div>
                ` : ""}
                <div class="project-meta-row">
                  <span class="status-pill"><span class="status-dot ${stDot}"></span>${escapeHtml(stText)}</span>
                  <span style="color:#71717A" title="${del.width || 1080}×${del.height || 1920} · ${del.fps || 30}fps">${escapeHtml(aspectName(del.width || 1080, del.height || 1920))}</span>
                </div>
                <div class="project-meta-row" style="font-size:12px;color:#71717A">
                  <span>${p.exportCount ? `已出 ${p.exportCount} 版` : "还没出片"}</span>
                  <span>${p.fixedFeedbackCount
                    ? `<strong style="color:var(--accent-crimson)">${p.fixedFeedbackCount} 条待你确认</strong>`
                    : p.openFeedbackCount ? `<strong style="color:var(--status-warn)">${p.openFeedbackCount} 条意见待改</strong>` : `<span title="${escapeHtml(p.styleRef || "")}">${escapeHtml(styleLabelOf(p))}</span>`}</span>
                </div>
                <div class="project-actions">
                  <button class="btn btn-primary btn-sm" style="flex:1" data-primary="${escapeHtml(primaryAction(p).act)}" data-pid-act="${escapeHtml(p.projectId)}">${escapeHtml(primaryAction(p).label)}</button>
                  <details class="more-menu">
                    <summary class="btn btn-sm" aria-label="${escapeHtml(p.title || p.projectId)} 的更多操作">更多</summary>
                    <div class="more-menu-list">
                      ${primaryAction(p).act !== "review" && p.exportCount ? `<button type="button" data-open-review="${escapeHtml(p.projectId)}">在完整审片台打开</button>` : ""}
                      ${primaryAction(p).act !== "sb" ? `<button type="button" data-open-sb="${escapeHtml(p.projectId)}">分镜与脚本</button>` : ""}
                      ${isBench(p) && (p.styleRef || p.styleId) ? `<button type="button" data-ref-style="${escapeHtml(p.projectId)}">参考它的风格</button>` : ""}
                      ${primaryAction(p).act !== "clone" ? `<button type="button" data-clone-pid="${escapeHtml(p.projectId)}">复制一份</button>` : ""}
                      <button type="button" data-meta-pid="${escapeHtml(p.projectId)}">改名与标签</button>
                      <button type="button" data-archive-pid="${escapeHtml(p.projectId)}">${p.archived ? "恢复" : "归档"}</button>
                    </div>
                  </details>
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
        if (btn.dataset.shelf) shelf = btn.dataset.shelf;
        draw();
        if (viewMode === "analytics") {
          loadLedger(!ledgerData);
        }
      });
    });

    if (viewMode === "analytics") {
      updateLedgerHost();
    }

    container.querySelector("#proj-engine-select")?.addEventListener("change", (e) => {
      engineFilter = e.target.value;
      draw();
    });
    container.querySelectorAll("[data-primary]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = btn.dataset.pidAct;
        const proj = allProjects.find((x) => x.projectId === pid);
        ctx.selectProject(pid);
        if (btn.dataset.primary === "inbox") {
          const it = inbox.projects.find((x) => x.projectId === pid)?.items?.[0];
          ctx.state.reviewIntent = { pid, revisionId: it?.revisionId || null };
          ctx.navigate("review", pid);
        } else if (btn.dataset.primary === "clone") {
          if (proj) openCloneModal(proj);
        } else if (btn.dataset.primary === "sb") {
          ctx.navigate("storyboard", pid);
        } else {
          ctx.navigate("review", pid);
        }
      });
    });
    container.querySelectorAll("[data-ref-style]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const proj = allProjects.find((x) => x.projectId === btn.dataset.refStyle);
        ctx.state.styleIntent = { ref: proj?.styleRef || null, id: proj?.styleId || null };
        ctx.navigate("assets");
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
          ctx.toast(nextArchived ? `已归档「${proj.title || proj.projectId}」，在「我的作品 › 已归档」里可以恢复` : `已恢复「${proj.title || proj.projectId}」`);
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

export async function openNewProjectModal(ctx, selectedRef = "") {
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
          <label class="field-label">编号 <span class="field-hint">英文字母、数字、-，用作文件夹名</span></label>
          <input class="input mono" name="projectId" required value="${escapeHtml(defaultId)}">
        </div>
        <div class="field">
          <label class="field-label">片名</label>
          <input class="input" name="title" required placeholder="例如：跨境合规实操第二期">
        </div>
      </div>

      <div class="form-grid-3">
        <div class="field">
          <label class="field-label">画幅</label>
          <select class="select" name="aspect">
            <option value="1080x1920">竖屏 9:16</option>
            <option value="1920x1080" selected>横屏 16:9</option>
            <option value="1080x1080">方形 1:1</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label">制作方式</label>
          <select class="select" name="engine">
            ${engineList.map((e) => `<option value="${escapeHtml(e.id)}" title="${escapeHtml(e.description)}"${e.id === engineDefault ? " selected" : ""}>${escapeHtml(e.label)}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label class="field-label">节奏跟着什么走</label>
          <select class="select" name="timingDriver">
            <option value="speech">口播</option>
            <option value="music">音乐节拍</option>
            <option value="action">画面里的动作</option>
            <option value="visual">纯视觉，不跟声音</option>
          </select>
        </div>
      </div>

      <div class="form-grid-3">
        <div class="field">
          <label class="field-label">风格</label>
          <select class="select" name="styleRef">
            <option value="">先不定（为这条片子单独生成一套）</option>
            ${styles.map((s) => `<option value="${escapeHtml(s.ref)}">${s.plate ? String(s.plate.index).padStart(2, "0") + " · " : ""}${escapeHtml(s.displayName || s.id)} ${escapeHtml(s.version)}（${s.locked ? "正式版" : "试用版"}）</option>`).join("")}
          </select>
          <span class="field-hint" id="np-style-hint" hidden>集锦动效适配竖屏，默认制作方式可直接装配。</span>
        </div>
        <div class="field">
          <label class="field-label">声音</label>
          <select class="select" name="audioPolicy">
            <option value="required" selected>必须有（口播或配乐）</option>
            <option value="optional">可有可无</option>
            <option value="none">不要声音</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label">每秒帧数</label>
          <input class="input mono" type="number" name="fps" value="30" min="24" max="60">
        </div>
      </div>

      <div class="field">
        <label class="field-label" title="写入 inputs/script.txt">口播稿 <span class="field-hint">可以先空着</span></label>
        <textarea class="textarea" name="script" rows="5" placeholder="直接粘贴完整旁白脚本或分幕大纲…"></textarea>
      </div>

      <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:#52525B">
        <input type="checkbox" name="starter" checked>
        同时生成一份可以改的分镜草稿
      </label>

      <div id="new-proj-err" class="error-banner" hidden></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:6px">
        <button type="button" class="btn btn-ghost" id="np-cancel">取消</button>
        <button type="submit" class="btn btn-primary">新建并去写分镜</button>
      </div>
    </form>
  `;

  ctx.openModal("新建视频项目", html);
  const form = document.getElementById("new-proj-form");
  const updateStyle = () => {
    const plate = styles.find((s) => s.ref === form.elements.styleRef.value)?.plate;
    document.getElementById("np-style-hint").hidden = !plate;
    if (plate && !form.elements.aspect.dataset.manual) form.elements.aspect.value = "1080x1920";
  };
  form.elements.aspect.addEventListener("change", () => { form.elements.aspect.dataset.manual = "1"; });
  form.elements.styleRef.addEventListener("change", updateStyle);
  if (selectedRef) {
    form.elements.styleRef.value = selectedRef;
    updateStyle();
    form.elements.title.focus();
  }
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
      ctx.toast(`已新建「${created.project.title || newPid}」`);
      ctx.selectProject(newPid);
      ctx.navigate("storyboard", newPid);
    } catch (err) {
      errBox.textContent = err.message || "创建失败";
      errBox.hidden = false;
    }
  });
}

export function projectForms(ctx,refresh){
  function openCloneModal(p) {
    const pid = p.projectId;
    ctx.openModal(`复制一份 · ${escapeHtml(p.title || pid)}`, `
      <form id="clone-proj-form" style="display:flex;flex-direction:column;gap:14px">
        <div class="form-grid-2">
          <div class="field">
            <label class="field-label">编号 <span class="field-hint">英文字母、数字、-、_，用作文件夹名</span></label>
            <input class="input mono" name="newProjectId" required value="${escapeHtml(`${pid}-COPY`)}">
          </div>
          <div class="field">
            <label class="field-label">片名</label>
            <input class="input" name="title" value="${escapeHtml(`${p.title || pid}（副本）`)}">
          </div>
        </div>
        <label class="agent-check">
          <input type="checkbox" name="includeAssets" checked>
          连素材一起复制（不勾选就从空素材开始）
        </label>
        <div class="agent-guard">只复制脚本、分镜和风格；旧的成片、看片意见和验收状态都不带过去，原视频保持不变。</div>
        <div id="clone-proj-err" class="error-banner" hidden></div>
        <div style="display:flex;justify-content:flex-end;gap:8px">
          <button type="button" class="btn btn-sm btn-ghost" id="clone-cancel">取消</button>
          <button type="submit" class="btn btn-sm btn-primary" id="clone-submit">复制</button>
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
        await refresh(createdPid);
        ctx.toast(`已复制一份：「${title || createdPid}」`);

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
    ctx.openModal(`改名与标签 · ${escapeHtml(p.title || pid)}`, `
      <form id="meta-proj-form" style="display:flex;flex-direction:column;gap:14px">
        <div class="field">
          <label class="field-label">片名 <span class="field-hint">1–120 字</span></label>
          <input class="input" name="title" required maxlength="120" value="${escapeHtml(p.title || pid)}">
        </div>
        <div class="field">
          <label class="field-label">标签 <span class="field-hint">逗号分隔，最多 12 个；打「标杆」「测试」的会放进「标杆与测试」</span></label>
          <input class="input" name="tags" placeholder="例如：跨境合规, 竖屏口播, 模板" value="${escapeHtml(tagsStr)}">
        </div>
        <div class="field">
          <label class="field-label">备注 <span class="field-hint">最多 500 字</span></label>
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
        await refresh();
        ctx.toast(`已保存「${title || pid}」的名字和标签`);

      } catch (err) {
        btn.disabled = false;
        errBox.textContent = err.message || "保存失败";
        errBox.hidden = false;
      }
    });
  }

  return {openCloneModal, openMetaModal};
}
