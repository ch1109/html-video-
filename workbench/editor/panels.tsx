import { ClipActions } from "./clipActions";
import { FieldDiff } from "./comparison";
import { Gallery, MotionControls } from "./gallery";
import type { Drafts } from "./drafts";
import { useState, useRef, useEffect } from "react";
import {
  FolderOpen,
  Type,
  Music2,
  Shapes,
  WandSparkles,
  Blend,
  Upload,
  Plus,
  Replace,
  Search,
  X,
  Lock,
  Unlock,
  Diamond,
  Copy,
  RotateCcw,
  HardDrive,
  PanelLeftClose,
} from "lucide-react";
import {
  file,
  value,
  clamp,
  type Timeline,
  type Clip,
  type Change,
} from "./composition";
import {
  type Op,
  type AiScope,
  type Asset,
  api,
  clock,
  pid,
  recall,
  remember,
} from "./api";
import { Art } from "./timeline";
const licenses: Record<string, string> = {
  unknown: "待确认", "commercial-ok": "已确认可商用", restricted: "限项目和用途",
  "reference-only": "仅供参考", forbidden: "禁止使用", unverified: "未通过核验",
};

function ImportDialog({ files, close, done }: {
  files: File[]; close: () => void; done: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [license, setLicense] = useState("unknown");
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog className="importDialog" ref={dialog} aria-label="登记素材" onCancel={(e) => {
      if (busy) e.preventDefault(); else close();
    }} onKeyDown={(e) => e.stopPropagation()}>
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const body = new FormData(e.currentTarget);
        setBusy(true);
        const failed: string[] = [];
        const pending: string[] = [];
        const ids = new Set<string>();
        for (const f of files) {
          body.set("file", f);
          try {
            const item: Asset = await api("upload", body);
            ids.add(item.assetId || item.src);
            if (item.previewError) pending.push(`${f.name} · ${item.previewError}`);
            if (item.missingFields?.length) pending.push(`${f.name} · 请核对${item.missingFields.join("、")}`);
          } catch (err) { failed.push(`${f.name} · ${String(err)}`); }
        }
        done([...failed, ...pending].join("；") || `已核对 ${files.length} 个文件，共 ${ids.size} 个不同素材`);
      }}>
        <strong>登记素材 · {files.length} 个文件</strong>
        <div className="importNames">{files.map((f) => f.name).join("、")}</div>
        {files.length > 1 && <small>以下登记适用于本批全部文件。授权不同请分批导入。</small>}
        <label>来源<input name="source" maxLength={500} placeholder="作者、素材库或来源说明" required={license === "commercial-ok"} /></label>
        <label>用途<input name="purpose" maxLength={500} placeholder="本项目中的实际用途" required={license === "commercial-ok"} /></label>
        <label>标签<input name="tags" maxLength={500} placeholder="多个标签用逗号分隔" /></label>
        <label>授权<select name="license" value={license} onChange={(e) => setLicense(e.target.value)}>
          {Object.entries(licenses).filter(([key]) => key !== "unverified").map(([key, label]) =>
            <option key={key} value={key}>{label}</option>)}
        </select></label>
        <small>{license === "restricted" ? "还需核对与项目和用途匹配的批准记录。" :
          license === "commercial-ok" ? "请确认已有有效商用许可，并填写来源和用途。" :
          license === "unknown" ? "可先做草案。正式商用交付前需补齐登记。" : "仅作登记，不能用于送审导出或交付。"}</small>
        {files.length === 1 && <label className="line" style={{display: "flex"}}>
          <input type="checkbox" name="supplement" style={{width: "auto", minHeight: 0}} />
          仅补齐同一文件的待确认登记，已引用的片段同步生效
        </label>}
        <div className="line"><button type="button" disabled={busy} onClick={close}>取消</button>
          <button className="primary" disabled={busy}>{busy ? "正在导入…" : "确认导入"}</button></div>
      </form>
    </dialog>
  );
}

const tabs = [
  ["素材", FolderOpen],
  ["文字", Type],
  ["音频", Music2],
  ["动效", Shapes],
  ["特效", WandSparkles],
  ["转场", Blend],
] as const;
export const animations = {
  none: "无动画",
  rise: "向上浮现",
  zoom: "放大入场",
  pulse: "呼吸",
  wipe: "横向揭示",
};
function Usage({id = ""}: {id?: string}) {
  const [assetId, setId] = useState(id);
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<string[]>([]);
  return <div>
    <div className="line">
      <input aria-label="素材 ID" placeholder="输入素材 ID" value={assetId} disabled={busy}
        onChange={e=>{ setId(e.target.value); setRows([]); }} />
      <button disabled={busy || !assetId.trim()} onClick={async ()=>{
        setBusy(true);
        try {
          const data = await api("usage",{assetId:assetId.trim()});
          type Hit = {projectId:string; version?:string; id:string; track:string; frame:number; end:number};
          setRows([
            ...(data.projects.length ? [`登记项目 · ${data.projects.join("、")}`] : []),
            ...data.uses.map((r:Hit)=>`${r.projectId} · ${r.version || "当前剪辑"} · ${r.track} / ${r.id} · 第 ${r.frame}–${r.end-1} 帧`),
            ...(!data.uses.length ? ["未找到可核验的引用"] : []),
            ...data.unverified.map((r:Hit)=>`${r.projectId} · ${r.version || "当前剪辑"} · 无法核验`),
          ]);
        } catch (e:any) { setRows([e.message]); } finally { setBusy(false); }
      }}>{busy ? "核对中…" : "查引用"}</button>
    </div>
    <div className="importNames" data-usage>{rows.map((row,i)=><div key={i}>{row}</div>)}</div>
  </div>;
}

function Recovery({revision, close, done}: {revision: number; close: () => void; done: () => void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [summary, setSummary] = useState("正在统计文件…");
  const [plan, setPlan] = useState<{ready: boolean; items: {src: string; candidate?: string; status: string}[]}>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
    api("storage").then(stats => setSummary(["原件", "代理", "缓存"].map((label, i) => {
      const row = stats[["originals", "proxies", "cache"][i]];
      return `${label} ${row.files} 个 · ${(row.bytes / 1048576).toFixed(2)} MiB`;
    }).join("　"))).catch(e => setSummary(e.message));
  }, []);
  return <dialog className="importDialog" ref={dialog} aria-label="素材管理" onKeyDown={e => e.stopPropagation()}
    onCancel={e => { if (busy) e.preventDefault(); else close(); }}>
    <strong>素材管理</strong>
    <p>{summary}</p>
    <Usage />
    <small>将丢失的导入原件放进项目的 inputs 文件夹。按内容查找，允许改名。全部匹配后复制回登记位置，保留原授权和时间线。</small>
    {plan && !plan.items.length && <p>没有缺失素材</p>}
    {plan?.items.map(item => <p key={item.src} style={{overflowWrap:"anywhere"}}>
      {item.src} · {item.status}{item.candidate && ` ← ${item.candidate}`}</p>)}
    <div className="line">
      <button disabled={busy} onClick={close}>关闭</button>
      <button disabled={busy} onClick={async () => {
        setBusy(true); setPlan(undefined);
        try { setPlan(await api("relinkcheck", {revision})); }
        catch (e: any) { setSummary(e.message); } finally { setBusy(false); }
      }}>查找缺失原件</button>
      {plan?.ready && <button className="tint" disabled={busy} onClick={async () => {
        setBusy(true);
        try { await api("relink", {revision, items: plan.items}); done(); }
        catch (e: any) { setSummary(e.message); setPlan(undefined); } finally { setBusy(false); }
      }}>确认批量恢复</button>}
    </div>
  </dialog>;
}

/** 统一素材时长展示为 MM:SS，避免与时间线制式割裂 */
function formatAssetDuration(seconds: number) {
  const total = Math.max(0, Math.round(seconds));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function Library({
  open,
  onOpen,
  onToggle,
  assets,
  t,
  frame,
  effect,
  selected,
  replacing,
  cancel,
  add,
  insert,
  patch,
  refresh,
  notify,
}: {
  open: boolean;
  onOpen: () => void;
  onToggle: () => void;
  assets: Asset[];
  t: Timeline;
  frame: number;
  effect: (c: Clip, p: Partial<Clip>, label: string, f: number) => void;
  selected?: Clip;
  replacing: boolean;
  cancel: () => void;
  add: (c: Partial<Clip>) => void;
  insert: (a: Asset, replace?: boolean) => void;
  patch: (x: Partial<Clip>) => void;
  refresh: () => void;
  notify: (s: string) => void;
}) {
  const [manage, setManage] = useState(false);
  const [tab, setTab] = useState("素材"),
    [group, setGroup] = useState("项目"),
    [q, query] = useState(""),
    [peek, view] = useState<Asset>();
  const upload = useRef<HTMLInputElement>(null);
  const peekCloseRef = useRef<HTMLButtonElement>(null);
  const [files, choose] = useState<File[]>([]);
  const [durations, setDurations] = useState<Record<string, string>>({});
  /** 素材预览弹层开启时监听 Escape 关闭并维护键盘焦点往返 */
  useEffect(() => {
    if (!peek) return;
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    peekCloseRef.current?.focus();
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      view(undefined);
    };
    window.addEventListener("keydown", onEsc, true);
    return () => {
      window.removeEventListener("keydown", onEsc, true);
      prev?.focus?.();
    };
  }, [peek]);
  useEffect(() => {
    if (replacing) {
      setTab("素材");
      query("");
      onOpen();
      if (!assets.some((a) => a.group === group && compatible(a))) {
        const available = assets.find(compatible);
        if (available) setGroup(available.group);
      }
    }
  }, [replacing, selected?.id]);
  const compatible = (a: Asset) =>
    selected &&
    !selected.locked &&
    ["video", "audio", "canvas", "image", "pending"].includes(selected.kind) &&
    (selected.kind === "audio"
      ? ["audio", "video"]
      : ["video", "image"]
    ).includes(a.kind);
  const list = assets.filter(
    (x) =>
      (!replacing || compatible(x)) &&
      (tab === "音频" ? x.kind === "audio" : q || x.group === group) &&
      [x.name, x.assetId, ...(x.tags || [])].some(v=>v?.toLowerCase().includes(q.toLowerCase())),
  );
  return (
    <aside className={"library " + (open ? "open" : "collapsed")}>
      {/* 始终挂载上传 input，确保收起态仍兼容拖拽与 E2E 文件导入 */}
      <input
        type="file"
        hidden
        ref={upload}
        multiple
        onChange={(e) => {
          choose(Array.from(e.target.files || []));
          e.target.value = "";
        }}
      />
      <nav className="tools" aria-label="剪辑素材工具">
        {tabs.map(([s, I]) => (
          <button
            type="button"
            className={open && tab === s ? "active" : ""}
            title={open && tab === s ? `收起${s}面板` : `展开${s}面板`}
            aria-pressed={open && tab === s}
            key={s}
            onClick={() => {
              cancel();
              if (open && tab === s) {
                onToggle();
              } else {
                setTab(s);
                onOpen();
              }
            }}
          >
            <I />
            <span>{s}</span>
          </button>
        ))}
        <span className="railSpacer" />
        <button
          type="button"
          className="railManage"
          title="素材管理"
          onClick={() => setManage(true)}
        >
          <HardDrive />
          <span>素材管理</span>
        </button>
      </nav>
      <div className="drawer" aria-hidden={!open}>
        <div className="drawerHead">
          <strong>{tab}</strong>
          <button
            type="button"
            title="收起素材抽屉"
            aria-label="收起素材抽屉"
            onClick={onToggle}
          >
            <PanelLeftClose />
          </button>
        </div>
        <div className="pad">
          {tab !== "素材" && tab !== "音频" ? (
            <Gallery
              key={tab}
              tab={tab}
              c={selected}
              t={t}
              frame={frame}
              apply={effect}
              add={add}
              notify={notify}
              patch={patch}
            />
          ) : (
            <>
              {replacing && (
                <div className="line replaceHint">
                  <span>替换「{selected?.name}」</span>
                  <button onClick={cancel}>取消</button>
                </div>
              )}
              <div className="search">
                <Search />
                <input
                  placeholder={replacing ? "搜索可替换素材" : "搜索全部素材"}
                  value={q}
                  onChange={(e) => query(e.target.value)}
                />
                <button className="tint" onClick={() => upload.current?.click()}>
                  <Upload />
                  导入
                </button>
              </div>
              {tab === "素材" && (
                <div className="groups">
                  {["项目", "共享", "AI", "导入"].map((g) => (
                    <button
                      className={group === g && !q ? "on" : ""}
                      key={g}
                      onClick={() => {
                        query("");
                        setGroup(g);
                      }}
                    >
                      {g === "AI" ? "AI 生成" : g}
                    </button>
                  ))}
                </div>
              )}
              <div className="grid">
                {list.map((a) => (
                  <div
                    className="asset"
                    key={a.src}
                    title={a.name}
                    draggable
                    onDragStart={(e) =>
                      e.dataTransfer.setData("application/avs", JSON.stringify(a))
                    }
                  >
                    <button
                      className="thumb"
                      title={"预览 · " + a.name}
                      onClick={() => view(a)}
                    >
                      {a.thumbnail ? <img loading="lazy" src={file(a.thumbnail)} alt="" /> : a.kind === "video" ? (
                        <video
                          preload="metadata"
                          onLoadedMetadata={(e) => {
                            const seconds = e.currentTarget.duration;
                            if (Number.isFinite(seconds))
                              setDurations((d) => ({
                                ...d,
                                [a.src]: formatAssetDuration(seconds),
                              }));
                          }}
                          muted
                          src={file(a.src) + "#t=0.1"}
                        />
                      ) : a.kind === "image" ? (
                        <img loading="lazy" src={file(a.src)} />
                      ) : a.kind === "audio" ? (
                        <Art src={a.src} wave width={140} />
                      ) : (
                        <span>Aa 字</span>
                      )}
                    </button>
                    <span className="assetType">
                      {(a.seconds ? formatAssetDuration(a.seconds) : durations[a.src]) ||
                        (
                          {
                            video: "视频",
                            audio: "音频",
                            image: "图片",
                            font: "字体",
                          } as Record<string, string>
                        )[a.kind]}
                    </span>
                    <div className="assetBtns">
                      {!replacing && (
                        <button title="添加到时间线" onClick={() => insert(a)}>
                          <Plus />
                        </button>
                      )}
                      {compatible(a) && (
                        <button
                          title="替换选中素材"
                          onClick={() => insert(a, true)}
                        >
                          <Replace />
                          {replacing ? "替换" : ""}
                        </button>
                      )}
                    </div>
                    {a.license && <small className="importStatus">{licenses[a.license] || "待确认"}
                      {!!a.missingFields?.length && ` · 核对${a.missingFields.join("、")}`}</small>}
                    <div>{a.name}</div>
                  </div>
                ))}
              </div>
              {!list.length && <p>这里还没有素材</p>}
            </>
          )}
        </div>
      </div>
      {manage && <Recovery key={t.revision} revision={t.revision} close={() => setManage(false)}
        done={() => { setManage(false); refresh(); notify("已恢复原件，原授权和时间线未改动"); }} />}
      {files.length > 0 && <ImportDialog files={files} close={() => choose([])} done={(message) => {
        choose([]); setTab("素材"); setGroup("导入"); query(""); onOpen(); refresh(); notify(message);
      }} />}
      {peek && (
        <dialog
          className="modal"
          open
          aria-modal="true"
          aria-label="素材预览"
          onClick={(e) => {
            if (e.target === e.currentTarget) view(undefined);
          }}
          onCancel={(e) => {
            e.preventDefault();
            view(undefined);
          }}
        >
          <div className="modal-card">
            <div className="line">
              {peek.name}
              <button
                ref={peekCloseRef}
                type="button"
                aria-label="关闭素材预览"
                onClick={() => view(undefined)}
              >
                <X />
              </button>
            </div>
            {peek.license && <div className="importNames">
              {peek.source || "来源待填"} · {peek.purpose || "用途待填"} · {licenses[peek.license] || "待确认"}
              {peek.tags?.length ? <div>标签 · {peek.tags.join("、")}</div> : null}
              {peek.previewError && <div>{peek.previewError}</div>}
              {peek.sha256 && <div>SHA-256 · {peek.sha256}</div>}
            </div>}
            {peek.assetId && <Usage key={peek.assetId} id={peek.assetId} />}
            {peek.kind === "audio" ? (
              <audio autoPlay controls src={file(peek.src)} />
            ) : peek.kind === "video" ? (
              <video autoPlay controls src={file(peek.src)} />
            ) : peek.kind === "image" ? (
              <img src={file(peek.src)} />
            ) : (
              <p>选中文字后可应用此字体</p>
            )}
            <button
              type="button"
              className="primary"
              onClick={() => {
                insert(peek, replacing);
                view(undefined);
              }}
            >
              {replacing ? "替换选中素材" : "使用素材"}
            </button>
          </div>
        </dialog>
      )}
    </aside>
  );
}
export function animated(
  c: Clip,
  f: number,
  patch: Partial<Clip>,
  toggle = false,
) {
  const keys = { ...c.keyframes };
  const result = { ...patch };
  for (const [k, n] of Object.entries(patch)) {
    if (typeof n !== "number" || (!toggle && !keys[k]?.length)) continue;
    const pts = keys[k] || [];
    keys[k] = pts.filter((x) => x.frame !== f);
    if (!toggle || keys[k].length === pts.length)
      keys[k].push({ frame: f, value: n });
    keys[k].sort((a, b) => a.frame - b.frame);
    delete (result as Record<string, unknown>)[k];
  }
  return { ...result, keyframes: keys };
}
export function Inspector({
  apply,
  range,
  applyGain,
  applyVisual,
  c,
  t,
  frame,
  patch,
  seek,
  drafts,
  replace,
  disabled,
}: {
  c: Clip;
  t: Timeline;
  frame: number;
  range?: [number, number];
  apply: (ops: Op[], note: string) => void;
  applyVisual: (start: number, end: number, values: Record<string, number | null>) => void;
  applyGain: (start: number, end: number, gain: number, rampFrames?: number) => void;
  patch: (x: Partial<Clip>) => void;
  seek: (f: number) => void;
  drafts: Drafts;
  replace: () => void;
  disabled: boolean;
}) {
  const f = clamp(frame - c.start, 0, c.duration - 1),
    audio = c.kind === "audio";
  const locks = c.fieldLocks || [];
  const [visualKey, chooseVisual] = useState("opacity");
  const [amount, setAmount] = useState("");
  const percent = visualKey === "scale" || visualKey === "opacity";
  const locked = (key: string) => locks.includes(
    key === "x" || key === "y" ? "position" : key === "text" || key.startsWith("params.") ? "text" :
    ["volume", "fadeIn", "fadeOut"].includes(key) ? "volume" : "");
  const overridden = (k: string) => c.visualRanges?.[k]?.some(r => r.start <= f && f < r.end);
  useEffect(() => setAmount(""), [visualKey, c.id, range?.[0], range?.[1]]);
  const [smoothGain, setSmoothGain] = useState(false);
  const lo = Math.max(c.start, range?.[0] ?? 0);
  const hi = Math.min(c.start + c.duration, range?.[1] ?? 0);
  function field(
    label: string,
    key: string,
    base: string,
    number?: { factor: number; frame?: number; fallback: number },
  ) {
    const draft = drafts.batch?.fields.findLast(
      (e) => e.key === key && e.id === c.id && e.frame === number?.frame,
    );
    return {
      disabled: locked(key) || overridden(key),
      value: draft?.raw ?? base,
      onChange: (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
      ) => drafts.edit(c, { label, key, raw: e.target.value, ...number }),
    };
  }
  function num(
    label: string,
    k: string,
    initial = 0,
    factor = 1,
    unit = "",
    key = true,
  ) {
    const n = value(c, k, f, initial),
      kf = c.keyframes?.[k] || [];
    const shown = +(n * factor).toFixed(2);
    return (
      <label className="param" key={k}>
        <span>{label}</span>
        <div>
          <input
            aria-label={label}
            type="number"
            {...field(label, k, String(shown), {
              factor,
              frame: key ? f : undefined,
              fallback: initial,
            })}
            step="any"
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
          />
          <small>{unit}</small>
        </div>
        {key ? (
          <button
            disabled={locked(k) || overridden(k)}
            title={kf.some((x) => x.frame === f) ? "删除关键帧" : "添加关键帧"}
            onClick={() => patch(animated(c, f, { [k]: n }, true))}
          >
            <Diamond
              className={kf.length ? "active" : ""}
              fill={kf.some((x) => x.frame === f) ? "currentColor" : "none"}
            />
          </button>
        ) : (
          <i />
        )}
      </label>
    );
  }
  /** 识别颜色类参数并规范化 HEX 供原生取色器消费 */
  const paramLabels: Record<string, string> = {
    title: "标题",
    sub: "字幕",
    metric: "重点",
    formula: "说明",
    color: "主色",
    accent: "强调色",
    bg: "背景色",
    background: "背景色",
    textColor: "文字色",
    stroke: "描边色",
    fill: "填充色",
  };
  function isColorParam(key: string, val: string) {
    return (
      /(color|colour|accent|fill|stroke|^bg$|background)/i.test(key) ||
      /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(val.trim())
    );
  }
  function normalizeHex(raw: string, fallback = "#ECEAE4") {
    const s = raw.trim();
    if (/^#[0-9a-f]{6}$/i.test(s)) return s;
    const m = s.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
    if (m) return `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}`;
    return fallback;
  }
  function colorField(label: string, key: string, base: string) {
    const props = field(label, key, base);
    const hex = normalizeHex(String(props.value || ""), "#ECEAE4");
    return (
      <div className="colorParam" key={key}>
        <span>{label}</span>
        <div className="colorControl">
          <label className="colorSwatchWrap" title={`选取${label}`}>
            <span className="colorSwatch" style={{ background: hex }} />
            <input
              type="color"
              aria-label={`${label}取色器`}
              disabled={props.disabled}
              value={hex}
              onChange={props.onChange}
            />
          </label>
          <input
            type="text"
            className="colorHex tnum"
            aria-label={label}
            placeholder="#ECEAE4"
            disabled={props.disabled}
            value={props.value}
            onChange={props.onChange}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
          />
        </div>
      </div>
    );
  }
  function text(label: string, s: string, key: string) {
    return (
      <label key={key} className="field">
        {label}
        <textarea {...field(label, key, s)} />
      </label>
    );
  }
  return (
    <div className="pad">
      <div className="line">
        <h3>{c.name || c.text || "片段"}</h3>
        <button
          className={c.locked ? "active" : ""}
          disabled={disabled}
          title="锁定片段"
          onClick={() => patch({ locked: !c.locked })}
        >
          {c.locked ? <Lock /> : <Unlock />}
        </button>
      </div>
      <fieldset
        onBlur={() => void drafts.flush()}
        onCompositionStart={() => drafts.composition(true)}
        onCompositionEnd={() => drafts.composition(false)}
        disabled={
          disabled ||
          c.locked ||
          t.tracks.some((x) => x.id === c.track && x.locked)
        }
      >
        <ClipActions key={c.id} c={c} t={t} frame={frame} apply={apply} />
        <div className="groups fieldLocks" aria-label="属性锁">
          {Object.entries({text:"文字",position:"位置",timing:"时间",volume:"音量"}).map(([key, name]) => {
            if ((key === "text" && !["text", "canvas"].includes(c.kind)) ||
                (key === "volume" && !audio && c.kind !== "video") || (key === "position" && audio)) return null;
            const held = locks.includes(key);
            return <button key={key} data-lock={key} aria-pressed={held} title={`${held ? "解锁" : "锁定"}${name}`}
              disabled={!!drafts.batch} onClick={() => patch({fieldLocks: held ? locks.filter(x => x !== key) : [...locks,key]})}>
              {held ? <Lock /> : <Unlock />}{name}
            </button>;
          })}
        </div>
        {["video", "audio", "image", "canvas", "pending"].includes(c.kind) && (
          <button className="tint" onClick={replace}>
            <Replace />
            替换素材
          </button>
        )}

        {c.kind === "text" && (
          <>
            {text("文字内容", c.text || "", "text")}
            <label className="field">
              字体
              <input {...field("字体", "font", c.font || "PingFang SC")} />
            </label>
            {num("字号", "fontSize", 64)}
          </>
        )}
        {["text", "shape"].includes(c.kind) &&
          colorField(
            "颜色",
            "color",
            c.color || (c.kind === "shape" ? "#E05A47" : "#ECEAE4"),
          )}
        {c.kind === "canvas" && (
          <details open>
            <summary>镜头参数</summary>
            {Object.entries(c.params || {}).map(([k, s]) => {
              const label = paramLabels[k] || k;
              return isColorParam(k, s)
                ? colorField(label, "params." + k, s)
                : text(label, s, "params." + k);
            })}
          </details>
        )}
        {!audio && c.kind !== "pending" && (
          <MotionControls c={c} patch={patch} num={num} field={field} />
        )}
        {!audio && (
          <>
            <details open>
              <summary>变换</summary>
              {num("位置 X", "x")}
              {num("位置 Y", "y")}
              {num("缩放", "scale", 1, 100, "%")}
              {num("旋转", "rotation", 0, 1, "°")}
              {num("不透明度", "opacity", 1, 100, "%")}
            </details>
            {c.kind !== "pending" && <details className="rangeVisual" open={!!range || !!c.visualRanges}>
              <summary>区间画面</summary>
              {!range || lo >= hi ? <small>用 I 和 O 标记片段内的区间。</small> : <>
                <p>仅覆盖 {lo} – {hi-1} 帧，恢复后沿用原曲线。</p>
                <label className="line">
                  <select aria-label="区间属性" value={visualKey} onChange={e => chooseVisual(e.target.value)}>
                    <option value="opacity">不透明度</option><option value="scale">缩放</option>
                    <option value="x">位置 X</option><option value="y">位置 Y</option>
                  </select>
                  <input aria-label="区间数值" type="number" step="any" disabled={locked(visualKey)}
                    value={amount} onChange={e => setAmount(e.target.value)} />{percent ? "%" : "px"}
                </label>
                <button data-visual-apply disabled={locked(visualKey) || !!drafts.batch || !amount}
                  onClick={() => applyVisual(lo, hi, {[visualKey]: Number(amount) / (percent ? 100 : 1)})}>应用到选区</button>
                <button data-visual-reset disabled={locked(visualKey) || !!drafts.batch || !c.visualRanges?.[visualKey]}
                  onClick={() => applyVisual(lo, hi, {[visualKey]: null})}>恢复该属性</button>
              </>}
              {Object.entries(c.visualRanges || {}).map(([key, spans]) => spans.map(r =>
                <button key={`${key}-${r.start}`} onClick={() => seek(c.start+r.start)}>
                  {({x:"位置 X",y:"位置 Y",scale:"缩放",opacity:"不透明度"} as Record<string,string>)[key]} · {c.start+r.start}–{c.start+r.end-1} 帧 · {key === "x" || key === "y" ? `${r.value}px` : `${+(100*r.value).toFixed(2)}%`}
                </button>))}
            </details>}
            <details>
              <summary>尺寸与裁切</summary>
              {num(
                "宽度",
                "width",
                c.kind === "shape"
                  ? t.width * 0.23
                  : c.kind === "text"
                    ? t.width * 0.9
                    : t.width,
              )}
              {num(
                "高度",
                "height",
                c.kind === "shape"
                  ? t.width * 0.23
                  : c.kind === "text"
                    ? (c.fontSize || 64) * 1.6
                    : t.height,
              )}
              {num("裁切", "crop", 0, 1, "%")}
              {num("模糊", "blur")}
            </details>
          </>
        )}
        {(audio || c.kind === "video") && (
          <>
            <label className="line">
              静音
              <input
                type="checkbox"
                disabled={locked("volume")}
                checked={!!c.muted}
                onChange={(e) => patch({ muted: e.target.checked })}
              />
            </label>
            {num("音量", "volume", 1, 100, "%")}
            <details
              className="range-gain"
              open={!!range || !!c.gainRanges?.length}
            >
              <summary>区间音量</summary>
              {!range ? (
                <small>用 I 和 O 标记需要调整的区间。</small>
              ) : lo >= hi ? (
                <small>选区与这个片段没有重叠。</small>
              ) : (
                <>
                  <p>
                    仅调整 {lo} – {hi - 1} 帧，保留原有音量曲线。
                  </p>
                  <label className="line">
                    <input type="checkbox" checked={smoothGain} disabled={hi - lo < 3}
                      onChange={e => setSmoothGain(e.target.checked)} />
                    {hi - lo < 3 ? "短渐变至少需 3 帧" : `短渐变 · 两端各 ${Math.min(3, Math.floor((hi - lo - 1) / 2))} 帧`}
                  </label>
                  <div className="groups">
                    {[0, 0.25, 0.5, 0.75, 1].map((gain) => (
                      <button
                        key={gain}
                        disabled={!!drafts.batch || locked("volume")}
                        title={
                          gain === 1
                            ? "恢复原音量"
                            : `保留原音量的 ${gain * 100}%`
                        }
                        onClick={() => applyGain(lo, hi, gain, smoothGain && gain !== 1 ? 3 : 0)}
                      >
                        {gain === 1
                          ? "恢复"
                          : gain === 0
                            ? "静音"
                            : `${gain * 100}%`}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {c.gainRanges?.map((r) => (
                <div className="line" key={r.start}>
                  <button onClick={() => seek(c.start + r.start)}>
                    {c.start + r.start} – {c.start + r.end - 1} 帧 ·{" "}
                    {+(r.gain * 100).toFixed(2)}%{r.ramp && " · 渐变"}
                  </button>
                  <button
                    disabled={!!drafts.batch || locked("volume")}
                    onClick={() =>
                      applyGain(c.start + r.start, c.start + r.end, 1)
                    }
                  >
                    恢复此段
                  </button>
                </div>
              ))}
            </details>
          </>
        )}
        <details open>
          <summary>{audio ? "音频过渡" : "动画与关键帧"}</summary>
          {!audio && c.animation && c.animation !== "none" && (
            <select
              value={c.animation || "none"}
              onChange={(e) => patch({ animation: e.target.value })}
            >
              {Object.entries(animations).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          )}
          {num("淡入", "fadeIn", 0, 1, "帧", false)}
          {num("淡出", "fadeOut", 0, 1, "帧", false)}
          {Array.from(
            new Set(
              Object.values(c.keyframes || {})
                .flat()
                .map((x) => x.frame)
                .filter((n) => n >= 0 && n < c.duration),
            ),
          )
            .sort((a, b) => a - b)
            .map((n) => (
              <button
                key={n}
                className="tint"
                onClick={() => seek(c.start + n)}
              >
                ◇ {n}
              </button>
            ))}
        </details>
        <details>
          <summary>时间与关联</summary>
          {num("起始帧", "start", 0, 1, "帧", false)}
          {num("时长", "duration", 0, 1, "帧", false)}
          <label className="field">
            关联组
            <input
              placeholder="同名组一起移动"
              {...field("关联组", "group", c.group || "")}
            />
          </label>
        </details>
      </fieldset>
    </div>
  );
}
export function Records({
  bound,
  setBound,
  t,
  c,
  frame,
  ai,
  range,
  readonly,
  compare,
  revert,
  restore,
  notify,
}: {
  t: Timeline;
  c?: Clip;
  frame: number;
  ai: boolean;
  bound: AiScope | null;
  setBound: (value: AiScope | null) => void;
  range?: [number, number];
  readonly: boolean;
  compare: (n: number, x: Change) => void;
  revert: (n: number) => void;
  restore: (n: number) => void;
  notify: (s: string) => void;
}) {
  const [confirmBatch, confirmRevert] = useState<number>();
  useEffect(() => confirmRevert(undefined), [t.revision, readonly]);
  const [note, set] = useState(() => recall("note", ""));
  const [scope, choose] = useState("");
  const [saving, setSaving] = useState(false);
  const [keepAudio, setKeepAudio] = useState(true);
  const [keepRevision, setKeepRevision] = useState(true);
  async function changeScope(
    action: { clear: true } | { start: number; end: number },
  ) {
    setSaving(true);
    try {
      const result = await api("scope", {
        revision: t.revision,
        expectedScope: bound,
        ...action,
      });
      setBound(result.aiScope);
      return true;
    } catch (err: any) {
      if (err.code === "EDIT_SCOPE_CHANGED" && err.details)
        setBound(err.details.aiScope);
      notify(err.message);
      return false;
    } finally {
      setSaving(false);
    }
  }
  useEffect(() => choose(""), [range?.[0], range?.[1], c?.id, ai]);
  const list = [...t.history].reverse().filter((x) => !ai || x.source === "ai");
  const mode = scope || (range ? "range" : c ? "clip" : "frame");
  const [from, end] =
    mode === "range" && range
      ? range
      : mode === "clip" && c
        ? [c.start, c.start + c.duration]
        : [frame, frame + 1];
  const stale = bound && bound.revision !== t.revision;
  const crossing = t.clips.filter((item) => {
    const until = item.start + item.duration;
    return (
      item.start < end && until > from && (item.start < from || until > end)
    );
  });
  const target =
    mode === "clip" && c
      ? "片段 " + c.id
      : mode === "range"
        ? "循环区间"
        : "播放头";
  const targetTitle =
    mode === "clip" && c
      ? `锁定片段 · ${c.name || c.text || c.id}`
      : mode === "range"
        ? "锁定循环区间"
        : "锁定当前单帧";
  return (
    <div className="pad">
      {ai && (
        <section className="callSheet" aria-label="局部交回 AI 通告单">
          <div className="callSheetHead">
            <h3>局部交回 AI</h3>
            <span className="callSheetRev tnum">R{t.revision}</span>
          </div>
          <div
            className="handoff"
            role="status"
            data-state={!bound ? "free" : stale ? "stale" : "active"}
          >
            {bound ? (
              <>
                <div className="handoffTop">
                  <span className="dot" aria-hidden="true" />
                  <strong>
                    {stale ? "上次交接已失效" : "已交接"} · 第 {bound.revision}{" "}
                    次修订
                  </strong>
                </div>
                <div className="handoffSpan tnum">
                  {bound.scope.start} – {bound.scope.end - 1} 帧 ·{" "}
                  {clock(bound.scope.start, t.fps)} –{" "}
                  {clock(bound.scope.end - 1, t.fps)}
                </div>
                <small>
                  {stale
                    ? "AI 暂时无法提交。请重新复制指令或解除限制。"
                    : "仅允许提交一次。重新复制会替换此范围。"}
                </small>
              </>
            ) : (
              <div className="handoffTop">
                <span className="dot" aria-hidden="true" />
                <span>尚未限制 AI 修改范围</span>
              </div>
            )}
          </div>
          <div className="callSheetLabel">范围锁定方式</div>
          <div className="groups scope">
            {[
              ["range", "循环区间"],
              ["clip", "选中片段"],
              ["frame", "当前帧"],
            ].map(([id, title]) => (
              <button
                key={id}
                className={mode === id ? "on" : ""}
                disabled={(id === "clip" && !c) || (id === "range" && !range)}
                aria-pressed={mode === id}
                onClick={() => choose(id)}
              >
                {title}
              </button>
            ))}
          </div>
          <div className="callSheetRange">
            <div className="callSheetRangeTop">
              <strong className="callSheetTarget">{targetTitle}</strong>
              <span className="callSheetTc tnum">
                {clock(from, t.fps)} – {clock(end - 1, t.fps)}
              </span>
            </div>
            <p className="interval">
              待交接 · {from} – {end - 1} 帧 · 共 {end - from} 帧
            </p>
            {!range && <small>快捷键 I / O 可在时间线标记循环区间</small>}
          </div>
          {crossing.length > 0 && (
            <details className="crossing">
              <summary>{crossing.length} 个片段跨出选区</summary>
              <p>区间音量可直接调整。修改整个片段请先分割或扩选。</p>
              {crossing.map((item) => (
                <div key={item.id}>
                  {item.name || item.id} · {item.start} –{" "}
                  {item.start + item.duration - 1} 帧
                </div>
              ))}
            </details>
          )}
          <div className="callSheetLabel">导演修订指令</div>
          <textarea
            placeholder="希望如何调整这个区间？（如节奏、镜头细节或文案）"
            value={note}
            onChange={(e) => {
              set(e.target.value);
              remember("note", e.target.value);
            }}
          />
          <label className="callSheetCheck">
            <input
              type="checkbox"
              checked={keepAudio}
              onChange={(e) => setKeepAudio(e.target.checked)}
            />
            保持原始配音与音效时间点不动
          </label>
          <label className="callSheetCheck">
            <input
              type="checkbox"
              checked={keepRevision}
              onChange={(e) => setKeepRevision(e.target.checked)}
            />
            修订生成后保留当前版本 R{t.revision} 可随时回退
          </label>
          <div className="callSheetActions">
            <button
              className="btnAccentOutline"
              disabled={!note.trim() || readonly || saving}
              onClick={async () => {
                if (!(await changeScope({ start: from, end }))) return;
                const constraints = [
                  keepAudio ? "保持原始配音与音效时间点不动" : "",
                  keepRevision ? `保留第 ${t.revision} 次修订以便随时回退` : "",
                ]
                  .filter(Boolean)
                  .join("；");
                const prompt = `项目 ${pid}，第 ${t.revision} 次修订，${target}，帧区间 [${from}, ${end})。${note}${constraints ? `（约束：${constraints}）` : ""}。先用 edit.get 核对修订、交接范围与锁定状态，用 edit.selection ${JSON.stringify({ projectId: pid, revision: t.revision, start: from, end })} 读取选区和相邻转场，先用 edit.plan 预演并核对影响和回退修订，再用 edit.apply 携带 "scope":{"start":${from},"end":${end}} 提交，局部画面用 rangeVisual，局部降低音量用 rangeGain，start 和 end 用时间线帧，gain 为 0 到 1 的倍率。超出范围先向我确认。`;
                try {
                  await navigator.clipboard.writeText(prompt);
                  notify("已复制，请粘贴给 Codex 或 Claude Code");
                } catch {
                  window.prompt("复制修改指令", prompt);
                }
              }}
            >
              <Copy />
              复制修改指令
            </button>
            <div className="callSheetSubActions">
              <button
                disabled={!bound || readonly || saving}
                onClick={async () => {
                  if (await changeScope({ clear: true }))
                    notify("已解除 AI 修改范围限制");
                }}
              >
                解除 AI 范围限制
              </button>
              {note && (
                <button
                  onClick={() => {
                    set("");
                    remember("note", "");
                  }}
                >
                  清空
                </button>
              )}
            </div>
          </div>
          {readonly && <p>请先返回当前版本并保存修改</p>}
        </section>
      )}
      <h3>{ai ? "AI 修改记录" : "历史版本"}</h3>
      {!list.length && <p>暂无修改记录</p>}
      {list.map((x) => (
        <article key={x.revision}>
          <small>
            {x.source === "ai" ? "AI" : "人工"} · 第 {x.revision} 次 ·{" "}
            {x.at.slice(11)}
          </small>
          <h4>{x.note}</h4>
          <p>
            {clock(x.start, t.fps)} — {clock(x.end, t.fps)}
          </p>
          <FieldDiff target={x.revision} />
          <div>
            <button onClick={() => compare(x.revision - 1, x)}>修改前</button>
            <button onClick={() => compare(x.revision, x)}>
              修改后
            </button>
            <button title="恢复这一版" onClick={() => restore(x.revision)}>
              <RotateCcw />
            </button>
          </div>
          {x.source === "ai" && x.action === "apply" && (confirmBatch === x.revision ?
            <div className="revertPrompt">
              <p>只回退第 {x.revision} 次 AI 修改？后续冲突会中止回退。可撤销本次回退。</p>
              <button disabled={readonly} data-revert-confirm onClick={() => {
                confirmRevert(undefined);
                revert(x.revision);
              }}>确认回退</button>
              <button onClick={() => confirmRevert(undefined)}>取消</button>
            </div> : <button disabled={readonly} onClick={() => confirmRevert(x.revision)}>回退此批</button>)}
        </article>
      ))}
      {!ai && t.revision > 0 && (
        <button onClick={() => restore(0)}>恢复初始工程</button>
      )}
    </div>
  );
}
