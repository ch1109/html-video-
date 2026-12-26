/** 交互演示（T11）与隔离交互沙盒（D4）：仅在 sample.interactive === true 时启用六态可操作沙盒（drag-snap / card-expand / inline-validate / toggle-switch）；否则诚实标「仅录屏演示」。 */
import { esc } from "../look-api.js";
import { player } from "./kit.js";

const STATE_NAME = {
  idle: "待操作",
  dragging: "拖动中",
  hover: "吸附预示",
  dropped: "已吸附落位",
  cancelled: "已取消回弹",
  error: "投放区域不匹配",
};

const STATE_LABEL = {
  "drag-snap": STATE_NAME,
  "card-expand": {
    idle: "待展开",
    dragging: "展开过渡中",
    hover: "悬停预览",
    dropped: "已展开详情",
    cancelled: "已收起回弹",
    error: "已锁定不可展开",
  },
  "inline-validate": {
    idle: "待输入",
    dragging: "输入校验中",
    hover: "已聚焦",
    dropped: "校验通过",
    cancelled: "已清空取消",
    error: "格式有误",
  },
  "toggle-switch": {
    idle: "默认状态",
    dragging: "切换按住中",
    hover: "悬停待切换",
    dropped: "已切换生效",
    cancelled: "已拨回原态",
    error: "锁定项不可选",
  },
};

const acceptsItem = (zone, item) => {
  if (!zone || !item) return false;
  if (zone.accept === "*") return true;
  if (Array.isArray(zone.accept)) return zone.accept.includes(item.group) || zone.accept.includes(item.id);
  return zone.accept === item.group || zone.accept === item.id;
};

const isSupportedConfig = (cfg) => {
  if (!cfg) return false;
  const k = cfg.kind || "drag-snap";
  if (k === "drag-snap") return Boolean(cfg.items?.length && cfg.zones?.length);
  if (k === "card-expand") return Boolean(cfg.cards?.length);
  if (k === "inline-validate") return Boolean(cfg.fields?.length);
  if (k === "toggle-switch") return Boolean(cfg.modes?.length >= 2);
  return false;
};

export const ready = (item, profile, live) =>
  Boolean((live?.interactive && isSupportedConfig(profile?.interactive)) || item?.videoUrl || item?.imageUrl);

/** 通用 D4 沙盒外壳与事件时间线/回放管理器 */
function createSandboxShell(host, { cfg, item, base, kind, defaultTitle, defaultGuide, nameOf = (x) => x }) {
  const labels = STATE_LABEL[kind] || STATE_NAME;
  let statusMsg = cfg.guide || defaultGuide;
  let sessionStart = 0;
  let log = [];
  let lastLog = [];
  let replaying = false;
  let replayIdx = -1;
  let replayTimers = [];
  let dead = false;

  const clearTimers = () => {
    replayTimers.forEach((id) => clearTimeout(id));
    replayTimers = [];
  };

  host.innerHTML = `
    <div class="lk2-sb" data-sb-arena data-sb-kind="${esc(kind)}" data-sb-state="idle">
      <div class="lk2-sb-head">
        <div>
          <strong>${esc(cfg.title || defaultTitle)}</strong>
          <span class="lk2-sb-badge" data-sb-badge data-state="idle">${esc(labels.idle)}</span>
        </div>
        <div class="lk2-btn-row">
          <button type="button" class="lk2-btn lk2-btn-sm" data-sb="replay" disabled>回放上次操作</button>
          <button type="button" class="lk2-btn lk2-btn-sm" data-sb="reset">重置</button>
        </div>
      </div>
      <p class="lk2-meta-text lk2-sb-msg" data-sb-msg role="status" aria-live="polite">${esc(statusMsg)}</p>
      <div class="lk2-sb-body" data-sb-body></div>
      <div class="lk2-sb-log-wrap">
        <span class="lk2-eyebrow">事件时间线</span>
        <ol class="lk2-sb-log" data-sb-log></ol>
      </div>
      ${
        base?.src
          ? `<details class="lk2-sb-rec"><summary>对比原录屏演示</summary><div class="lk2-sb-rec-body"><video src="${esc(base.src)}" poster="${esc(base.poster || "")}" muted loop playsinline controls aria-label="${esc(item?.title || "录屏演示")}"></video></div></details>`
          : ""
      }
    </div>`;

  const setStatus = (nextState, msg) => {
    statusMsg = msg;
    const badge = host.querySelector("[data-sb-badge]");
    const note = host.querySelector("[data-sb-msg]");
    const arena = host.querySelector("[data-sb-arena]");
    if (badge) {
      badge.textContent = labels[nextState] || nextState;
      badge.dataset.state = nextState;
    }
    if (note) note.textContent = msg;
    if (arena) arena.dataset.sbState = nextState;
  };

  const paintLog = () => {
    const ul = host.querySelector("[data-sb-log]");
    const replayBtn = host.querySelector('[data-sb="replay"]');
    if (replayBtn) replayBtn.disabled = replaying || !lastLog.length;
    if (!ul) return;
    const list = replaying ? lastLog : log;
    if (!list.length) {
      ul.innerHTML = `<li class="lk2-sb-empty">尚未记录操作事件</li>`;
      return;
    }
    ul.innerHTML = list
      .map(
        (ev, idx) => `
        <li class="${replaying && idx === replayIdx ? "is-active" : ""}" data-sb-ev="${idx}">
          <span class="mono lk2-sb-t">${(ev.t / 1000).toFixed(2)}s</span>
          <span class="lk2-sb-st is-${esc(ev.state)}">${esc(labels[ev.state] || ev.state)}</span>
          <span>${esc(nameOf(ev.item, ev.zone, ev))}</span>
        </li>`
      )
      .join("");
  };

  const record = (type, itemId, zoneId, nextState, extra = {}) => {
    const now = performance.now();
    if (!log.length) sessionStart = now;
    const ev = { t: Math.round(now - sessionStart), type, item: itemId || "", zone: zoneId || "", state: nextState, ...extra };
    log.push(ev);
    lastLog = log.slice();
    paintLog();
  };

  const resetLog = () => {
    clearTimers();
    replaying = false;
    replayIdx = -1;
    log = [];
    paintLog();
  };

  const replay = (applyEvent, onReset) => {
    if (!lastLog.length || replaying) return;
    clearTimers();
    const seq = lastLog.slice();
    replaying = true;
    replayIdx = -1;
    onReset();
    setStatus("idle", "正在回放上次操作…");
    paintLog();

    seq.forEach((ev, idx) => {
      const tid = setTimeout(() => {
        if (dead || !host.isConnected) return;
        replayIdx = idx;
        applyEvent(ev);
        paintLog();
        if (idx === seq.length - 1) {
          const endTid = setTimeout(() => {
            if (dead || !host.isConnected) return;
            replaying = false;
            replayIdx = -1;
            paintLog();
          }, 420);
          replayTimers.push(endTid);
        }
      }, 220 + idx * 520);
      replayTimers.push(tid);
    });
  };

  paintLog();

  return {
    body: host.querySelector("[data-sb-body]"),
    setStatus,
    record,
    resetLog,
    replay,
    isReplaying: () => replaying,
    destroy: () => {
      dead = true;
      clearTimers();
    },
    bindActions: (onReset, onReplay) => {
      host.querySelector('[data-sb="reset"]')?.addEventListener("click", onReset);
      host.querySelector('[data-sb="replay"]')?.addEventListener("click", onReplay);
    },
  };
}

/** 校验字段规则（inline-validate 专用） */
function checkFieldRule(field, rawValue) {
  const val = String(rawValue ?? "").trim();
  const rule = String(field.rule || "").trim();
  const low = rule.toLowerCase();
  const hintLow = `${field.label || ""} ${rule}`.toLowerCase();
  if (!val) return false;
  if (/^\/.+\/[a-z]*$/.test(rule)) {
    try {
      const last = rule.lastIndexOf("/");
      const re = new RegExp(rule.slice(1, last), rule.slice(last + 1));
      return re.test(val);
    } catch {
      return val.length >= 2;
    }
  }
  if (/email|mail|邮箱/.test(hintLow)) return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val);
  if (/11\s*位.*数字/.test(rule) || /phone|mobile|手机|电话/.test(hintLow)) return /^1[3-9]\d{9}$/.test(val.replace(/[\s-]/g, ""));
  if (/url|http|链接|网址/.test(hintLow)) return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(val);
  const minMatch = /min[:=](\d+)/.exec(low) || /至少\s*(\d+)\s*个?字/.exec(rule) || /(\d+)\s*位/.exec(rule);
  if (/number|num|integer|数字|数值/.test(low)) {
    return /^-?\d+(?:\.\d+)?$/.test(val) && (!minMatch || val.replace(/\D/g, "").length === Number(minMatch[1]));
  }
  if (/slug|code|英文/.test(low)) return /^[a-zA-Z0-9_-]{2,}$/.test(val);
  if (minMatch) return val.length >= Number(minMatch[1]);
  return val.length >= 2;
}

/** 模式一：卡片原地展开（card-expand） */
function mountCardExpand(host, { cfg, item, base }) {
  const cards = cfg.cards;
  const cardById = (id) => cards.find((c) => c.id === id);
  let expandedId = null;
  let hoverId = null;
  let errorId = null;
  let transTimer = 0;

  const shell = createSandboxShell(host, {
    cfg,
    item,
    base,
    kind: "card-expand",
    defaultTitle: "卡片展开交互沙盒",
    defaultGuide: "悬停或聚焦卡片预览，点击或按 Enter 原地展开详情；点锁定卡可查看错误反馈，按 Esc 收起。",
    nameOf: (id) => cardById(id)?.title || id || "",
  });

  const paint = (focusSel = "") => {
    shell.body.innerHTML = `
      <div class="lk2-sb-cards" role="list" aria-label="可展开卡片列表">
        ${cards
          .map((c) => {
            const isOpen = expandedId === c.id;
            const isErr = errorId === c.id;
            const isHover = hoverId === c.id && !isOpen && !isErr;
            const cls = [
              "lk2-sb-ecard",
              isOpen ? "is-expanded" : "",
              isErr ? "is-error" : "",
              isHover ? "is-hover" : "",
              c.locked ? "is-locked" : "",
            ]
              .filter(Boolean)
              .join(" ");
            return `<article class="${cls}" role="listitem" data-ecard="${esc(c.id)}">
              <button type="button" class="lk2-sb-ecard-btn" data-ecard-btn="${esc(c.id)}" aria-expanded="${isOpen}"${c.locked ? ' aria-disabled="true"' : ""}>
                <div class="lk2-sb-ecard-top">
                  <strong>${esc(c.title)}</strong>
                  ${c.tag ? `<span class="lk2-tag">${esc(c.tag)}</span>` : ""}
                  ${c.locked ? `<span class="lk2-sb-locktag">已锁定</span>` : ""}
                </div>
                ${
                  isOpen
                    ? `<p class="lk2-sb-ecard-sum">${esc(c.summary)}</p>
                       <span class="lk2-sb-ecard-act">点击或按 Esc 收起详情</span>`
                    : `<p class="lk2-sb-ecard-peek">${esc(c.summary)}</p>
                       <span class="lk2-sb-ecard-act">${c.locked ? "当前已锁定，点击查看原因" : "点击展开详情"}</span>`
                }
              </button>
              ${
                isOpen
                  ? `<div class="lk2-sb-ecard-foot">
                      <button type="button" class="lk2-btn lk2-btn-sm" data-ecard-close="${esc(c.id)}">收起详情</button>
                    </div>`
                  : ""
              }
            </article>`;
          })
          .join("")}
      </div>`;

    shell.body.querySelectorAll("[data-ecard-btn]").forEach((btn) => {
      const id = btn.dataset.ecardBtn;
      const card = cardById(id);
      if (!card) return;
      btn.addEventListener("mouseenter", () => {
        if (shell.isReplaying() || expandedId === id) return;
        if (hoverId === id) return;
        hoverId = id;
        errorId = null;
        shell.record("hover", id, "", "hover");
        shell.setStatus("hover", `悬停在「${card.title}」，点击或按 Enter 可尝试展开。`);
        shell.body.querySelector(`[data-ecard="${CSS.escape(id)}"]`)?.classList.add("is-hover");
      });
      btn.addEventListener("mouseleave", () => {
        if (hoverId === id) hoverId = null;
        shell.body.querySelector(`[data-ecard="${CSS.escape(id)}"]`)?.classList.remove("is-hover");
      });
      btn.addEventListener("focus", () => {
        if (shell.isReplaying() || expandedId === id) return;
        hoverId = id;
        shell.body.querySelector(`[data-ecard="${CSS.escape(id)}"]`)?.classList.add("is-hover");
      });
      btn.addEventListener("blur", () => {
        if (hoverId === id) hoverId = null;
        shell.body.querySelector(`[data-ecard="${CSS.escape(id)}"]`)?.classList.remove("is-hover");
      });
      btn.addEventListener("click", () => {
        if (shell.isReplaying()) return;
        if (expandedId === id) return collapse(id);
        activate(id);
      });
      btn.addEventListener("keydown", (e) => {
        if (shell.isReplaying()) return;
        if (e.key === "Escape" && expandedId === id) {
          e.preventDefault();
          collapse(id, { focusBack: true });
        }
      });
    });

    shell.body.querySelectorAll("[data-ecard-close]").forEach((btn) =>
      btn.addEventListener("click", () => {
        if (!shell.isReplaying()) collapse(btn.dataset.ecardClose, { focusBack: true });
      })
    );

    if (focusSel) shell.body.querySelector(focusSel)?.focus({ preventScroll: true });
  };

  const activate = (id, { fromReplay = false } = {}) => {
    const card = cardById(id);
    if (!card) return;
    clearTimeout(transTimer);
    if (card.locked) {
      expandedId = null;
      hoverId = null;
      errorId = id;
      if (!fromReplay) shell.record("error", id, "", "error");
      shell.setStatus("error", `「${card.title}」已锁定，当前不可展开预览。`);
      paint(`[data-ecard-btn="${CSS.escape(id)}"]`);
      return;
    }
    errorId = null;
    hoverId = null;
    if (!fromReplay) {
      shell.record("expand_start", id, "", "dragging");
      shell.setStatus("dragging", `正在展开「${card.title}」…`);
      transTimer = setTimeout(() => {
        expandedId = id;
        shell.record("expand_done", id, "", "dropped");
        shell.setStatus("dropped", `已展开「${card.title}」详情，按 Esc 或点「收起详情」返回。`);
        paint(`[data-ecard-close="${CSS.escape(id)}"]`);
      }, 90);
    } else {
      expandedId = id;
      shell.setStatus("dropped", `已展开「${card.title}」详情。`);
      paint();
    }
  };

  const collapse = (id = expandedId, { fromReplay = false, focusBack = false } = {}) => {
    if (!id) return;
    clearTimeout(transTimer);
    const card = cardById(id);
    expandedId = null;
    errorId = null;
    hoverId = null;
    if (!fromReplay) shell.record("collapse", id, "", "cancelled");
    shell.setStatus("cancelled", `已收起「${card?.title || id}」并返回列表。`);
    paint(focusBack ? `[data-ecard-btn="${CSS.escape(id)}"]` : "");
  };

  const reset = () => {
    clearTimeout(transTimer);
    expandedId = null;
    hoverId = null;
    errorId = null;
    shell.resetLog();
    shell.setStatus("idle", cfg.guide || "已重置。点击任意卡片展开预览。");
    paint();
  };

  const onKeyEsc = (e) => {
    if (e.key === "Escape" && expandedId && !shell.isReplaying() && host.contains(document.activeElement)) {
      e.preventDefault();
      collapse(expandedId, { focusBack: true });
    }
  };
  window.addEventListener("keydown", onKeyEsc);

  shell.bindActions(reset, () =>
    shell.replay(
      (ev) => {
        const card = cardById(ev.item);
        if (ev.type === "hover") {
          hoverId = ev.item;
          shell.setStatus("hover", `悬停在「${card?.title || ev.item}」`);
          paint();
        } else if (ev.type === "expand_start") {
          shell.setStatus("dragging", `正在展开「${card?.title || ev.item}」…`);
        } else if (ev.type === "expand_done") {
          activate(ev.item, { fromReplay: true });
        } else if (ev.type === "error") {
          errorId = ev.item;
          expandedId = null;
          shell.setStatus("error", `「${card?.title || ev.item}」已锁定，不可展开。`);
          paint();
        } else if (ev.type === "collapse") {
          collapse(ev.item, { fromReplay: true });
        }
      },
      () => {
        expandedId = null;
        hoverId = null;
        errorId = null;
        paint();
      }
    )
  );

  paint();
  return () => {
    clearTimeout(transTimer);
    window.removeEventListener("keydown", onKeyEsc);
    shell.destroy();
  };
}

/** 模式二：表单就地校验（inline-validate） */
function mountInlineValidate(host, { cfg, item, base }) {
  const fields = cfg.fields;
  const fieldById = (id) => fields.find((f) => f.id === id);
  let values = Object.fromEntries(fields.map((f) => [f.id, ""]));
  let errors = {};
  let validMap = {};

  const shell = createSandboxShell(host, {
    cfg,
    item,
    base,
    kind: "inline-validate",
    defaultTitle: "表单就地校验沙盒",
    defaultGuide: "聚焦输入框并填写内容，格式有误会在输入框下方就地提示；按 Esc 可清空当前输入。",
    nameOf: (id, _z, ev) => `${fieldById(id)?.label || id || ""}${ev?.value ? `（${ev.value}）` : ""}`,
  });

  const paintFieldsState = () => {
    fields.forEach((f) => {
      const wrap = shell.body.querySelector(`[data-iv-field="${CSS.escape(f.id)}"]`);
      const input = shell.body.querySelector(`[data-iv-input="${CSS.escape(f.id)}"]`);
      const errEl = shell.body.querySelector(`[data-iv-err="${CSS.escape(f.id)}"]`);
      if (input && input.value !== (values[f.id] || "")) input.value = values[f.id] || "";
      if (wrap) {
        wrap.classList.toggle("is-error", Boolean(errors[f.id]));
        wrap.classList.toggle("is-valid", Boolean(validMap[f.id]));
      }
      if (errEl) {
        errEl.hidden = !errors[f.id];
        errEl.textContent = errors[f.id] || "";
      }
    });
  };

  shell.body.innerHTML = `
    <form class="lk2-sb-form" data-iv-form novalidate>
      ${fields
        .map(
          (f) => `<div class="lk2-sb-field" data-iv-field="${esc(f.id)}">
            <label for="lk2-iv-${esc(f.id)}">
              <strong>${esc(f.label)}</strong>
              ${f.example ? `<small>示例：${esc(f.example)}</small>` : ""}
            </label>
            <input id="lk2-iv-${esc(f.id)}" type="text" class="lk2-input" data-iv-input="${esc(f.id)}" placeholder="${esc(f.placeholder || "")}" autocomplete="off">
            <p class="lk2-sb-err" data-iv-err="${esc(f.id)}" role="alert" hidden></p>
          </div>`
        )
        .join("")}
      <div class="lk2-btn-row">
        <button type="submit" class="lk2-btn lk2-btn-sm lk2-btn-primary">提交校验</button>
      </div>
    </form>`;

  const validateOne = (f, raw, { fromReplay = false } = {}) => {
    const val = String(raw ?? "").trim();
    values[f.id] = raw;
    if (checkFieldRule(f, val)) {
      delete errors[f.id];
      validMap[f.id] = true;
      if (!fromReplay) shell.record("pass", f.id, "", "dropped", { value: val });
      shell.setStatus("dropped", `「${f.label}」格式校验通过。`);
      paintFieldsState();
      return true;
    }
    delete validMap[f.id];
    const hint = f.errorHint || `请输入合法的${f.label}`;
    errors[f.id] = f.example && !hint.includes(f.example) ? `${hint}（例如：${f.example}）` : hint;
    if (!fromReplay) shell.record("invalid", f.id, "", "error", { value: val });
    shell.setStatus("error", `「${f.label}」校验未通过：${errors[f.id]}`);
    paintFieldsState();
    return false;
  };

  shell.body.querySelectorAll("[data-iv-input]").forEach((inp) => {
    const id = inp.dataset.ivInput;
    const f = fieldById(id);
    if (!f) return;
    inp.addEventListener("focus", () => {
      if (shell.isReplaying()) return;
      shell.record("focus", id, "", "hover");
      shell.setStatus("hover", `正在编辑「${f.label}」，完成后失焦或点「提交校验」。`);
    });
    inp.addEventListener("input", () => {
      if (shell.isReplaying()) return;
      values[id] = inp.value;
      delete errors[id];
      delete validMap[id];
      paintFieldsState();
      shell.record("input", id, "", "dragging", { value: inp.value });
      shell.setStatus("dragging", `正在输入「${f.label}」…`);
    });
    inp.addEventListener("blur", () => {
      if (shell.isReplaying() || !inp.value.trim()) return;
      validateOne(f, inp.value);
    });
    inp.addEventListener("keydown", (e) => {
      if (shell.isReplaying()) return;
      if (e.key === "Escape") {
        e.preventDefault();
        values[id] = "";
        delete errors[id];
        delete validMap[id];
        paintFieldsState();
        shell.record("clear", id, "", "cancelled");
        shell.setStatus("cancelled", `已清空「${f.label}」并取消本次输入。`);
      }
    });
  });

  shell.body.querySelector("[data-iv-form]")?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (shell.isReplaying()) return;
    let firstBad = null;
    let allGood = true;
    fields.forEach((f) => {
      const ok = validateOne(f, values[f.id] || "");
      if (!ok) {
        allGood = false;
        if (!firstBad) firstBad = f;
      }
    });
    if (allGood) {
      shell.setStatus("dropped", "全部字段校验通过（隔离沙盒，未提交外部服务）。");
    } else if (firstBad) {
      shell.body.querySelector(`[data-iv-input="${CSS.escape(firstBad.id)}"]`)?.focus({ preventScroll: true });
    }
  });

  const reset = () => {
    values = Object.fromEntries(fields.map((f) => [f.id, ""]));
    errors = {};
    validMap = {};
    paintFieldsState();
    shell.resetLog();
    shell.setStatus("idle", cfg.guide || "已重置。输入任意内容体验就地校验反馈。");
  };

  shell.bindActions(reset, () =>
    shell.replay(
      (ev) => {
        const f = fieldById(ev.item);
        if (!f) return;
        if (ev.type === "focus") {
          shell.setStatus("hover", `聚焦「${f.label}」`);
        } else if (ev.type === "input") {
          values[f.id] = ev.value || "";
          delete errors[f.id];
          delete validMap[f.id];
          paintFieldsState();
          shell.setStatus("dragging", `输入「${f.label}」：${ev.value || ""}`);
        } else if (ev.type === "invalid") {
          validateOne(f, ev.value || "", { fromReplay: true });
        } else if (ev.type === "pass") {
          validateOne(f, ev.value || "", { fromReplay: true });
        } else if (ev.type === "clear") {
          values[f.id] = "";
          delete errors[f.id];
          delete validMap[f.id];
          paintFieldsState();
          shell.setStatus("cancelled", `已清空「${f.label}」。`);
        }
      },
      () => {
        values = Object.fromEntries(fields.map((f) => [f.id, ""]));
        errors = {};
        validMap = {};
        paintFieldsState();
      }
    )
  );

  paintFieldsState();
  return () => shell.destroy();
}

/** 模式三：昼夜/双态拨动开关（toggle-switch） */
function mountToggleSwitch(host, { cfg, item, base }) {
  const modes = cfg.modes;
  const lockedOpt = cfg.lockedOption
    ? typeof cfg.lockedOption === "string"
      ? { label: cfg.lockedOption, reason: `「${cfg.lockedOption}」当前已锁定，暂不可切换。` }
      : { label: cfg.lockedOption.label || "锁定模式", reason: cfg.lockedOption.reason || `「${cfg.lockedOption.label || "该模式"}」当前已锁定，暂不可切换。` }
    : null;
  let activeIdx = 0;

  const shell = createSandboxShell(host, {
    cfg,
    item,
    base,
    kind: "toggle-switch",
    defaultTitle: "昼夜切换交互沙盒",
    defaultGuide: "点击或按空格/回车拨动开关，观察圆形扩散换肤；按 Esc 可快速拨回默认模式。",
    nameOf: (id) => modes.find((m) => m.id === id)?.label || lockedOpt?.label || id || "",
  });

  const paint = (origin = "50% 50%", animate = false) => {
    const cur = modes[activeIdx] || modes[0];
    const next = modes[activeIdx === 0 ? 1 : 0];
    shell.body.innerHTML = `
      <div class="lk2-sb-toggle-stage${animate ? " is-reveal" : ""}" data-theme="${esc(cur.theme || (activeIdx ? "dark" : "light"))}" style="--tx:${origin.split(" ")[0]};--ty:${origin.split(" ")[1]}">
        <div class="lk2-sb-toggle-top">
          <div>
            <strong>${esc(cur.label)}</strong>
            <p>${esc(cur.summary || "")}</p>
          </div>
          <button type="button" class="lk2-sb-switch${activeIdx === 1 ? " is-on" : ""}" data-ts-btn role="switch" aria-checked="${activeIdx === 1}" aria-label="切换至${esc(next.label)}">
            <span class="lk2-sb-knob" aria-hidden="true"></span>
          </button>
        </div>
        <div class="lk2-sb-toggle-meta">
          ${modes.map((m, i) => `<span class="lk2-sb-mode-pill${i === activeIdx ? " is-on" : ""}">${esc(m.label)}</span>`).join("")}
          ${lockedOpt ? `<button type="button" class="lk2-sb-locked-btn" data-ts-locked aria-disabled="true">${esc(lockedOpt.label)}（已锁定）</button>` : ""}
        </div>
      </div>`;

    const sw = shell.body.querySelector("[data-ts-btn]");
    sw?.addEventListener("mouseenter", () => {
      if (shell.isReplaying()) return;
      shell.record("hover", modes[activeIdx === 0 ? 1 : 0].id, "", "hover");
      shell.setStatus("hover", `悬停在开关上，松开或点击切换至「${next.label}」。`);
    });
    sw?.addEventListener("pointerdown", () => {
      if (shell.isReplaying()) return;
      shell.record("hold", cur.id, "", "dragging");
      shell.setStatus("dragging", "正在拨动开关…");
    });
    sw?.addEventListener("click", (e) => {
      if (shell.isReplaying()) return;
      const stageEl = shell.body.querySelector(".lk2-sb-toggle-stage");
      const r = stageEl?.getBoundingClientRect();
      const ox = r && e.clientX ? `${Math.round(((e.clientX - r.left) / r.width) * 100)}%` : "85%";
      const oy = r && e.clientY ? `${Math.round(((e.clientY - r.top) / r.height) * 100)}%` : "25%";
      if (activeIdx === 0) switchTo(1, `${ox} ${oy}`);
      else switchTo(0, `${ox} ${oy}`, { asCancel: true });
    });
    sw?.addEventListener("keydown", (e) => {
      if (shell.isReplaying()) return;
      if (e.key === "Escape" && activeIdx !== 0) {
        e.preventDefault();
        switchTo(0, "85% 25%", { asCancel: true });
      }
    });

    shell.body.querySelector("[data-ts-locked]")?.addEventListener("click", () => {
      if (shell.isReplaying() || !lockedOpt) return;
      shell.record("locked", lockedOpt.label, "", "error");
      shell.setStatus("error", lockedOpt.reason);
      shell.body.querySelector(".lk2-sb-toggle-stage")?.classList.add("is-err");
    });
  };

  const switchTo = (idx, origin = "85% 25%", { fromReplay = false, asCancel = false } = {}) => {
    activeIdx = idx;
    const m = modes[idx];
    if (!fromReplay) shell.record(asCancel ? "revert" : "toggle", m.id, "", asCancel ? "cancelled" : "dropped");
    shell.setStatus(asCancel ? "cancelled" : "dropped", asCancel ? `已拨回「${m.label}」。` : `已切换至「${m.label}」并完成扩散过渡。`);
    paint(origin, true);
    if (!fromReplay) shell.body.querySelector("[data-ts-btn]")?.focus({ preventScroll: true });
  };

  const reset = () => {
    activeIdx = 0;
    shell.resetLog();
    shell.setStatus("idle", cfg.guide || "已重置到默认状态。");
    paint();
  };

  const onKeyEsc = (e) => {
    if (e.key === "Escape" && activeIdx !== 0 && !shell.isReplaying() && host.contains(document.activeElement)) {
      e.preventDefault();
      switchTo(0, "85% 25%", { asCancel: true });
    }
  };
  window.addEventListener("keydown", onKeyEsc);

  shell.bindActions(reset, () =>
    shell.replay(
      (ev) => {
        if (ev.type === "hover") {
          shell.setStatus("hover", "悬停在开关上。");
        } else if (ev.type === "hold") {
          shell.setStatus("dragging", "正在拨动开关…");
        } else if (ev.type === "toggle") {
          switchTo(1, "85% 25%", { fromReplay: true });
        } else if (ev.type === "revert") {
          switchTo(0, "85% 25%", { fromReplay: true, asCancel: true });
        } else if (ev.type === "locked" && lockedOpt) {
          shell.setStatus("error", lockedOpt.reason);
          shell.body.querySelector(".lk2-sb-toggle-stage")?.classList.add("is-err");
        }
      },
      () => {
        activeIdx = 0;
        paint();
      }
    )
  );

  paint();
  return () => {
    window.removeEventListener("keydown", onKeyEsc);
    shell.destroy();
  };
}

export function mount(host, { item, profile, live, base, hasViewLack = false }) {
  const cfg = profile?.interactive || null;
  const canInteract = Boolean(live?.interactive === true && isSupportedConfig(cfg));

  // 非交互条目：严禁伪造按钮或可拖拽控件，明确标注「仅录屏演示」
  if (!canInteract) {
    host.innerHTML = `
      <div class="lk2-sb-readonly">
        ${hasViewLack ? "" : `<p class="lk2-lack">仅录屏演示，暂不可直接操作。</p>`}
        <div data-sb-fallback></div>
      </div>`;
    const slot = host.querySelector("[data-sb-fallback]");
    if (base?.src) {
      const p = player(slot, base);
      return () => p.destroy();
    }
    if (item?.imageUrl || item?.posterUrl) {
      const u = item.imageUrl || item.posterUrl;
      slot.innerHTML = `<div class="lk2-stage-frame"><img class="lk2-video" src="${esc(u)}" alt="${esc(item.title || "")}"></div>`;
    }
    return () => {};
  }

  const kind = cfg.kind || "drag-snap";
  if (kind === "card-expand") return mountCardExpand(host, { cfg, item, base });
  if (kind === "inline-validate") return mountInlineValidate(host, { cfg, item, base });
  if (kind === "toggle-switch") return mountToggleSwitch(host, { cfg, item, base });

  // 默认路径：drag-snap（100% 保持 E125 现有 DOM 结构、选择器与六态语义不变）
  const items = cfg.items;
  const zones = cfg.zones;
  const zoneLabel = (id) => zones.find((z) => z.id === id)?.label || id || "";
  const itemLabel = (id) => items.find((x) => x.id === id)?.label || id || "";
  const acceptText = (z) => (Array.isArray(z.accept) ? z.accept.join(" / ") : z.accept === "*" ? "任意项" : z.accept);

  let statusMsg = cfg.guide || "拖起任意卡片放入对应区域；也可用空格/回车抓起，方向键或 Tab 选区域，回车放下，Esc 取消。";
  let placements = {};
  let grabbedId = null;
  let hoverZoneId = null;
  let errorZoneId = null;
  let sessionStart = 0;
  let log = [];
  let lastLog = [];
  let replaying = false;
  let replayIdx = -1;
  let replayTimers = [];
  let dead = false;
  let dragCleanup = null;

  const clearReplayTimers = () => {
    replayTimers.forEach((id) => clearTimeout(id));
    replayTimers = [];
  };

  const record = (type, itemId, zoneId, nextState) => {
    const now = performance.now();
    if (!log.length) sessionStart = now;
    const ev = { t: Math.round(now - sessionStart), type, item: itemId || "", zone: zoneId || "", state: nextState };
    log.push(ev);
    lastLog = log.slice();
  };

  const setStatus = (nextState, msg) => {
    statusMsg = msg;
    const badge = host.querySelector("[data-sb-badge]");
    const note = host.querySelector("[data-sb-msg]");
    const arena = host.querySelector("[data-sb-arena]");
    if (badge) {
      badge.textContent = STATE_NAME[nextState] || nextState;
      badge.dataset.state = nextState;
    }
    if (note) note.textContent = msg;
    if (arena) arena.dataset.sbState = nextState;
  };

  const paintLog = () => {
    const ul = host.querySelector("[data-sb-log]");
    const replayBtn = host.querySelector('[data-sb="replay"]');
    if (replayBtn) replayBtn.disabled = replaying || !lastLog.length;
    if (!ul) return;
    const list = replaying ? lastLog : log;
    if (!list.length) {
      ul.innerHTML = `<li class="lk2-sb-empty">尚未记录操作事件</li>`;
      return;
    }
    ul.innerHTML = list
      .map(
        (ev, idx) => `
        <li class="${replaying && idx === replayIdx ? "is-active" : ""}" data-sb-ev="${idx}">
          <span class="mono lk2-sb-t">${(ev.t / 1000).toFixed(2)}s</span>
          <span class="lk2-sb-st is-${esc(ev.state)}">${esc(STATE_NAME[ev.state] || ev.state)}</span>
          <span>${esc(itemLabel(ev.item))}${ev.zone ? ` → ${esc(zoneLabel(ev.zone))}` : ""}</span>
        </li>`
      )
      .join("");
  };

  const paintBoard = () => {
    const pool = host.querySelector("[data-sb-pool]");
    const zoneWrap = host.querySelector("[data-sb-zones]");
    if (!pool || !zoneWrap) return;

    const freeItems = items.filter((it) => !placements[it.id]);
    pool.innerHTML = freeItems.length
      ? freeItems
          .map(
            (it) => `<button type="button" class="lk2-sb-item${grabbedId === it.id ? " is-grabbed" : ""}" data-sb-item="${esc(it.id)}" aria-grabbed="${grabbedId === it.id}">
              <strong>${esc(it.label)}</strong>
              <small>${esc(it.group)}</small>
            </button>`
          )
          .join("")
      : `<span class="lk2-meta-text">全部卡片已就位，点「重置」可再试一次。</span>`;

    zoneWrap.innerHTML = zones
      .map((z) => {
        const inside = items.filter((it) => placements[it.id] === z.id);
        const cls = [
          "lk2-sb-zone",
          hoverZoneId === z.id ? "is-hover" : "",
          errorZoneId === z.id ? "is-error" : "",
          inside.length ? "is-filled" : "",
        ]
          .filter(Boolean)
          .join(" ");
        return `<div class="${cls}" data-sb-zone="${esc(z.id)}" tabindex="0" role="button" aria-label="${esc(z.label)}（接收 ${esc(acceptText(z))}）">
          <div class="lk2-sb-zone-head">
            <strong>${esc(z.label)}</strong>
            <small>接收：${esc(acceptText(z))}</small>
          </div>
          <div class="lk2-sb-zone-body">
            ${
              inside.length
                ? inside.map((it) => `<span class="lk2-sb-placed">${esc(it.label)}</span>`).join("")
                : `<span class="lk2-sb-placeholder">${hoverZoneId === z.id ? "松开以吸附落位" : "拖到这里"}</span>`
            }
          </div>
        </div>`;
      })
      .join("");

    bindArena();
    paintLog();
  };

  const applyDrop = (itemId, zoneId, { fromReplay = false } = {}) => {
    const it = items.find((x) => x.id === itemId);
    const z = zones.find((x) => x.id === zoneId);
    grabbedId = null;
    hoverZoneId = null;
    if (!it || !z) {
      errorZoneId = null;
      if (!fromReplay) record("cancel", itemId, "", "cancelled");
      setStatus("cancelled", `已取消「${itemLabel(itemId)}」拖动，回弹至原位。`);
      paintBoard();
      return;
    }
    if (acceptsItem(z, it)) {
      errorZoneId = null;
      placements[it.id] = z.id;
      if (!fromReplay) record("drop", it.id, z.id, "dropped");
      setStatus("dropped", `已将「${it.label}」吸附落位到「${z.label}」。`);
      paintBoard();
    } else {
      errorZoneId = z.id;
      if (!fromReplay) record("error", it.id, z.id, "error");
      setStatus("error", `投放失败：「${it.label}」（${it.group}）与「${z.label}」（接收 ${acceptText(z)}）不匹配，已回弹原位。`);
      paintBoard();
    }
  };

  const cancelGrab = (itemId = grabbedId, { fromReplay = false, focusBack = false } = {}) => {
    if (!itemId) return;
    grabbedId = null;
    hoverZoneId = null;
    errorZoneId = null;
    if (!fromReplay) record("cancel", itemId, "", "cancelled");
    setStatus("cancelled", `已取消「${itemLabel(itemId)}」拖动，回弹至原位。`);
    paintBoard();
    if (focusBack) host.querySelector(`[data-sb-item="${CSS.escape(itemId)}"]`)?.focus({ preventScroll: true });
  };

  const startGrab = (itemId, { fromReplay = false, focusZone = false } = {}) => {
    if (replaying && !fromReplay) return;
    grabbedId = itemId;
    hoverZoneId = null;
    errorZoneId = null;
    if (!fromReplay) record("grab", itemId, "", "dragging");
    setStatus("dragging", `正在拖动「${itemLabel(itemId)}」，移入目标区域查看吸附预示。`);
    paintBoard();
    if (focusZone) host.querySelector("[data-sb-zone]")?.focus({ preventScroll: true });
  };

  const hoverZone = (zoneId, { fromReplay = false } = {}) => {
    if (!grabbedId || hoverZoneId === zoneId) return;
    hoverZoneId = zoneId;
    if (!fromReplay) record("hover", grabbedId, zoneId, "hover");
    setStatus("hover", `经过「${zoneLabel(zoneId)}」，松开或按回车尝试吸附落位。`);
    host.querySelectorAll("[data-sb-zone]").forEach((el) => {
      const hit = el.dataset.sbZone === zoneId;
      el.classList.toggle("is-hover", hit);
      const ph = el.querySelector(".lk2-sb-placeholder");
      if (ph) ph.textContent = hit ? "松开以吸附落位" : "拖到这里";
    });
    paintLog();
  };

  const bindArena = () => {
    host.querySelectorAll("[data-sb-item]").forEach((el) => {
      const id = el.dataset.sbItem;
      el.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        if (replaying) return;
        e.preventDefault();
        const startX = e.clientX;
        const startY = e.clientY;
        let moved = false;
        let lastZone = null;

        const ghost = el.cloneNode(true);
        ghost.classList.add("lk2-sb-ghost");
        ghost.style.left = `${e.clientX}px`;
        ghost.style.top = `${e.clientY}px`;
        document.body.append(ghost);

        startGrab(id);

        const zoneAt = (x, y) => {
          ghost.style.display = "none";
          const under = document.elementFromPoint(x, y)?.closest?.("[data-sb-zone]");
          ghost.style.display = "";
          return under && host.contains(under) ? under.dataset.sbZone : null;
        };

        const onMove = (ev) => {
          if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 4) moved = true;
          ghost.style.left = `${ev.clientX}px`;
          ghost.style.top = `${ev.clientY}px`;
          const zid = zoneAt(ev.clientX, ev.clientY);
          if (zid !== lastZone) {
            lastZone = zid;
            if (zid) hoverZone(zid);
            else {
              hoverZoneId = null;
              setStatus("dragging", `正在拖动「${itemLabel(id)}」，移入目标区域查看吸附预示。`);
              host.querySelectorAll("[data-sb-zone]").forEach((zEl) => {
                zEl.classList.remove("is-hover");
                const ph = zEl.querySelector(".lk2-sb-placeholder");
                if (ph) ph.textContent = "拖到这里";
              });
            }
          }
        };

        const cleanupDrag = () => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          window.removeEventListener("pointercancel", onCancel);
          window.removeEventListener("keydown", onEsc);
          ghost.remove();
          dragCleanup = null;
        };

        const onUp = (ev) => {
          const zid = zoneAt(ev.clientX, ev.clientY);
          cleanupDrag();
          if (!moved && !zid) {
            setStatus("dragging", `已抓起「${itemLabel(id)}」，点击目标区域或按回车放下，Esc 取消。`);
            return;
          }
          if (zid) applyDrop(id, zid);
          else cancelGrab(id);
        };

        const onCancel = () => {
          cleanupDrag();
          cancelGrab(id);
        };

        const onEsc = (ev) => {
          if (ev.key === "Escape") {
            ev.preventDefault();
            cleanupDrag();
            cancelGrab(id, { focusBack: true });
          }
        };

        dragCleanup = cleanupDrag;
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onCancel);
        window.addEventListener("keydown", onEsc);
      });

      el.addEventListener("keydown", (e) => {
        if (replaying) return;
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          if (grabbedId === id) cancelGrab(id, { focusBack: true });
          else startGrab(id, { focusZone: true });
        } else if (e.key === "Escape" && grabbedId === id) {
          e.preventDefault();
          cancelGrab(id, { focusBack: true });
        }
      });
    });

    host.querySelectorAll("[data-sb-zone]").forEach((zEl, zIdx) => {
      const zid = zEl.dataset.sbZone;
      zEl.addEventListener("focus", () => {
        if (grabbedId && !replaying) hoverZone(zid);
      });
      zEl.addEventListener("click", () => {
        if (grabbedId && !replaying) applyDrop(grabbedId, zid);
      });
      zEl.addEventListener("keydown", (e) => {
        if (replaying) return;
        const allZones = [...host.querySelectorAll("[data-sb-zone]")];
        if (e.key === "Escape" && grabbedId) {
          e.preventDefault();
          cancelGrab(grabbedId, { focusBack: true });
        } else if ((e.key === "Enter" || e.key === " ") && grabbedId) {
          e.preventDefault();
          applyDrop(grabbedId, zid);
        } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
          e.preventDefault();
          allZones[(zIdx + 1) % allZones.length]?.focus({ preventScroll: true });
        } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
          e.preventDefault();
          allZones[(zIdx - 1 + allZones.length) % allZones.length]?.focus({ preventScroll: true });
        }
      });
    });
  };

  const resetSandbox = ({ keepLast = true } = {}) => {
    clearReplayTimers();
    dragCleanup?.();
    replaying = false;
    replayIdx = -1;
    placements = {};
    grabbedId = null;
    hoverZoneId = null;
    errorZoneId = null;
    log = [];
    if (!keepLast) lastLog = [];
    setStatus("idle", cfg.guide || "已重置。拖起任意卡片放入对应区域，或使用键盘操作。");
    paintBoard();
  };

  const replayLast = () => {
    if (!lastLog.length || replaying) return;
    clearReplayTimers();
    dragCleanup?.();
    const seq = lastLog.slice();
    replaying = true;
    replayIdx = -1;
    placements = {};
    grabbedId = null;
    hoverZoneId = null;
    errorZoneId = null;
    setStatus("idle", "正在回放上次操作…");
    paintBoard();

    seq.forEach((ev, idx) => {
      const delay = 220 + idx * 520;
      const tid = setTimeout(() => {
        if (dead || !host.isConnected) return;
        replayIdx = idx;
        if (ev.type === "grab") startGrab(ev.item, { fromReplay: true });
        else if (ev.type === "hover") {
          if (!grabbedId) grabbedId = ev.item;
          hoverZone(ev.zone, { fromReplay: true });
        } else if (ev.type === "drop" || ev.type === "error") applyDrop(ev.item, ev.zone, { fromReplay: true });
        else if (ev.type === "cancel") cancelGrab(ev.item, { fromReplay: true });
        paintLog();
        if (idx === seq.length - 1) {
          const endTid = setTimeout(() => {
            if (dead || !host.isConnected) return;
            replaying = false;
            replayIdx = -1;
            paintLog();
          }, 450);
          replayTimers.push(endTid);
        }
      }, delay);
      replayTimers.push(tid);
    });
  };

  host.innerHTML = `
    <div class="lk2-sb" data-sb-arena data-sb-state="idle">
      <div class="lk2-sb-head">
        <div>
          <strong>${esc(cfg.title || "拖放吸附交互沙盒")}</strong>
          <span class="lk2-sb-badge" data-sb-badge data-state="idle">${esc(STATE_NAME.idle)}</span>
        </div>
        <div class="lk2-btn-row">
          <button type="button" class="lk2-btn lk2-btn-sm" data-sb="replay" disabled>回放上次操作</button>
          <button type="button" class="lk2-btn lk2-btn-sm" data-sb="reset">重置</button>
        </div>
      </div>
      <p class="lk2-meta-text lk2-sb-msg" data-sb-msg role="status" aria-live="polite">${esc(statusMsg)}</p>
      <div class="lk2-sb-pool-wrap">
        <span class="lk2-eyebrow">待拖放卡片（隔离沙盒，不影响作品）</span>
        <div class="lk2-sb-pool" data-sb-pool></div>
      </div>
      <div class="lk2-sb-zones" data-sb-zones role="group" aria-label="目标投放区域"></div>
      <div class="lk2-sb-log-wrap">
        <span class="lk2-eyebrow">事件时间线</span>
        <ol class="lk2-sb-log" data-sb-log></ol>
      </div>
      ${
        base?.src
          ? `<details class="lk2-sb-rec"><summary>对比原录屏演示</summary><div class="lk2-sb-rec-body"><video src="${esc(base.src)}" poster="${esc(base.poster || "")}" muted loop playsinline controls aria-label="${esc(item?.title || "录屏演示")}"></video></div></details>`
          : ""
      }
    </div>`;

  host.querySelector('[data-sb="reset"]')?.addEventListener("click", () => resetSandbox({ keepLast: true }));
  host.querySelector('[data-sb="replay"]')?.addEventListener("click", replayLast);
  paintBoard();

  return () => {
    dead = true;
    clearReplayTimers();
    dragCleanup?.();
  };
}
