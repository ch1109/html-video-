import { useEffect, useRef, useState } from "react";
import { api, pid, clock, type Doc } from "./api";
import { value, type Clip, type Timeline } from "./composition";
import { Copy, AlertTriangle } from "lucide-react";

// A draft describes one field, never a stale copy of the entire clip.
export type Field = {
  key: string;
  label: string;
  raw: string;
  factor?: number;
  frame?: number;
  fallback?: number;
};
type Edit = Field & { id: string; name: string; kind: string; start: number };
type Batch = { revision: number; fields: Edit[] };
const storageKey = `avs:${pid}:drafts`;
function load(): Batch | undefined {
  try {
    const data = JSON.parse(sessionStorage.getItem(storageKey) || "null");
    if (Array.isArray(data?.fields) && data.fields.length) return data;
  } catch {}
}
function current(c: Clip, e: Edit) {
  if (e.key.startsWith("params.")) return c.params?.[e.key.slice(7)] ?? "";
  if (e.factor)
    return String(
      +(value(c, e.key, e.frame ?? 0, e.fallback) * e.factor).toFixed(2),
    );
  return String(c[e.key as keyof Clip] ?? "");
}
function operations(t: Timeline, fields: Edit[]) {
  const clips = new Map(t.clips.map((c) => [c.id, { ...c }]));
  return fields.flatMap((e) => {
    const c = clips.get(e.id);
    if (!c || c.kind !== e.kind) throw Error("片段已删除或替换，请先复制草稿");
    if (e.factor && (!e.raw.trim() || !Number.isFinite(+e.raw)))
      throw Error(`请填写有效的${e.label}`);
    if (current(c, e) === e.raw) return [];
    const k = e.key,
      n = +e.raw / (e.factor || 1);
    let patch: Partial<Clip>;
    if (k.startsWith("params.")) patch = { params: { [k.slice(7)]: e.raw } };
    else if (e.frame !== undefined && c.keyframes?.[k]?.length) {
      const pts = c.keyframes[k].filter((p) => p.frame !== e.frame);
      pts.push({ frame: e.frame, value: n });
      patch = {
        keyframes: {
          ...c.keyframes,
          [k]: pts.sort((a, b) => a.frame - b.frame),
        },
      };
      c.keyframes = patch.keyframes;
    } else patch = { [k]: e.factor ? n : e.raw };
    return [{ op: "update", id: c.id, patch }];
  });
}
export function useDrafts(doc: Doc, update: (d: Doc) => void) {
  const [batch, setBatch] = useState(load);
  const [saving, setSaving] = useState(false),
    [issue, setIssue] = useState("");
  const edits = useRef(batch),
    latest = useRef(doc),
    timer = useRef(0),
    composing = useRef(false),
    inFlight = useRef<Promise<Doc | undefined> | null>(null),
    blocked = useRef(false),
    backedUp = useRef(true);
  latest.current = doc;
  function store(b?: Batch) {
    edits.current = b;
    setBatch(b);
    try {
      if (b) sessionStorage.setItem(storageKey, JSON.stringify(b));
      else sessionStorage.removeItem(storageKey);
      backedUp.current = true;
    } catch {
      backedUp.current = false;
    }
  }
  function stop(message: string) {
    blocked.current = true;
    setIssue(message);
  }
  async function saveAll(): Promise<Doc | undefined> {
    let d = latest.current;
    while (edits.current) {
      const snapshot = edits.current;
      try {
        if (snapshot.revision !== d.timeline.revision) {
          if (
            snapshot.fields.every((e) => {
              const c = d.timeline.clips.find((x) => x.id === e.id);
              return c && c.kind === e.kind && current(c, e) === e.raw;
            })
          ) {
            store();
            break;
          }
          stop("工程已更新，请核对两份内容");
          return;
        }
        const ops = operations(d.timeline, snapshot.fields);
        if (ops.length) {
          d = await api("apply", {
            revision: snapshot.revision,
            operations: ops,
            note: `调整 ${snapshot.fields[0].name} · ${snapshot.fields.map((e) => e.label).join("、")}`,
          });
          latest.current = d;
          update(d);
        }
        // Keep keystrokes made while the previous revision was in flight.
        const rest = edits.current.fields.filter(
          (e) => !snapshot.fields.includes(e),
        );
        store(
          rest.length
            ? { revision: d.timeline.revision, fields: rest }
            : undefined,
        );
      } catch (err: any) {
        if (err.code === "EDIT_CONFLICT") {
          try {
            const fresh = await api("get");
            latest.current = fresh;
            update(fresh);
            // A pre-reload request may already have committed these same values.
            d = fresh;
            if (snapshot.revision !== d.timeline.revision) continue;
            stop("工程已更新，请核对两份内容");
          } catch {
            stop("暂时无法读取最新工程，请稍后重试");
          }
        } else stop(err.message || "暂时无法保存，请稍后重试");
        return;
      }
      if (composing.current && edits.current) return;
    }
    return d;
  }
  function flush(): Promise<Doc | undefined> {
    clearTimeout(timer.current);
    if (blocked.current || composing.current) return Promise.resolve(undefined);
    if (inFlight.current) return inFlight.current;
    if (!edits.current) return Promise.resolve(latest.current);
    setSaving(true);
    return (inFlight.current = saveAll().finally(() => {
      inFlight.current = null;
      setSaving(false);
    }));
  }
  function schedule() {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 650);
  }
  function edit(c: Clip, field: Field) {
    const prev = edits.current;
    const fields = (prev?.fields || []).filter(
      (e) => e.id !== c.id || e.key !== field.key || e.frame !== field.frame,
    );
    fields.push({
      ...field,
      id: c.id,
      kind: c.kind,
      start: c.start,
      name: c.name || "片段",
    });
    store({
      revision: prev?.revision ?? latest.current.timeline.revision,
      fields,
    });
    if (field.factor && !field.raw) clearTimeout(timer.current);
    else schedule();
  }
  useEffect(() => {
    if (edits.current) void flush();
    const warn = (ev: BeforeUnloadEvent) => {
      if (edits.current && !backedUp.current) {
        ev.preventDefault();
        ev.returnValue = true;
      }
    };
    const hide = () => {
      if (document.hidden) void flush();
    };
    window.addEventListener("beforeunload", warn);
    window.addEventListener("pagehide", hide);
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("pagehide", hide);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  function revise(index: number, raw: string) {
    const b = edits.current;
    if (b)
      store({
        ...b,
        fields: b.fields.map((e, i) => (i === index ? { ...e, raw } : e)),
      });
  }
  function resolve(mine: boolean) {
    blocked.current = false;
    setIssue("");
    if (mine && edits.current) {
      store({ ...edits.current, revision: latest.current.timeline.revision });
      void flush();
    } else store();
  }
  return {
    batch,
    edit,
    saving,
    issue,
    flush,
    resolve,
    revise,
    // Recovery stores local input separately. Keep the project side and locks live,
    // but never refresh while editing normally or resubmitting a recovered draft.
    canRefresh: () => !edits.current || (blocked.current && !inFlight.current),
    composition: (active: boolean) => {
      composing.current = active;
      if (!active) schedule();
    },
  };
}
export type Drafts = ReturnType<typeof useDrafts>;
export function Recovery({ drafts, doc }: { drafts: Drafts; doc: Doc }) {
  const [copied, setCopied] = useState(false);
  const { issue, batch, resolve } = drafts;
  useEffect(() => {
    if (issue) {
      setCopied(false);
      document.querySelector<HTMLElement>(".recover")?.focus();
    }
  }, [issue]);
  if (!issue || !batch) return null;
  const t = doc.timeline;
  const rows = batch.fields.map((e) => ({
    e,
    c: t.clips.find((x) => x.id === e.id),
  }));
  const locked =
    doc.readonly ||
    doc.approved ||
    rows.some(
      ({ c, e }) =>
        !c ||
        c.kind !== e.kind ||
        c.locked ||
        t.tracks.some((x) => x.id === c.track && x.locked),
    );
  return (
    <div className="modal">
      <div
        className="recover"
        tabIndex={-1}
        role="dialog"
        aria-label="保留编辑草稿"
        aria-modal="true"
      >
        <h3>
          <AlertTriangle /> {issue}
        </h3>
        <p>你的输入还在。选择要保留的内容后再继续剪辑。</p>
        {rows.map(({ e, c }, i) => (
          <section key={i}>
            <h4>
              {e.name} · {e.label} ·{" "}
              {clock((c?.start ?? e.start) + (e.frame ?? 0), t.fps)}
            </h4>
            <small>工程当前内容 · R{t.revision}</small>
            <div>{c ? current(c, e) || "（空）" : "片段已移除"}</div>
            <small>我的草稿 · 基于 R{batch.revision}</small>
            <textarea
              aria-label={"草稿 · " + e.label}
              value={e.raw}
              onChange={(ev) => {
                drafts.revise(i, ev.target.value);
                setCopied(false);
              }}
            />
          </section>
        ))}
        {locked && <p>片段已锁定、替换或不可编辑，请先复制草稿。</p>}
        <div className="line">
          <button
            onClick={async () => {
              const text = rows.map(({ e }) => e.raw).join("\n");
              try {
                await navigator.clipboard.writeText(text);
                setCopied(true);
              } catch {
                window.prompt("复制草稿", text);
              }
            }}
          >
            <Copy />
            {copied ? "已复制" : "复制草稿"}
          </button>
          <button onClick={() => resolve(false)}>采用工程内容</button>
          <button
            className="primary"
            disabled={!!locked}
            onClick={() => resolve(true)}
          >
            {t.revision === batch.revision ? "重试保存" : "保留我的修改"}
          </button>
        </div>
      </div>
    </div>
  );
}
