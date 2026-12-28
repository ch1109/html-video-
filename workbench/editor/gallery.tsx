import React, { useEffect, useState } from "react";
import { Star, Search, BookmarkPlus } from "lucide-react";
import { api, clock } from "./api";
import type { Clip, Timeline } from "./composition";
import {
  catalog,
  curves,
  ease,
  Graphic,
  Overlay,
  Lettering,
  motionStyle,
  presentation,
  type Motion,
} from "./motion";
type Group = keyof typeof catalog;
const labels: Record<Group, string> = {
  enter: "入场",
  exit: "出场",
  loop: "循环",
  combo: "组合",
  fx: "特效",
  transition: "转场",
  title: "文字",
  graphic: "组件",
};
const combos: Record<string, Motion> = {
  drift: { enter: "rise", loopMotion: "float", exit: "fade" },
  stamp: { enter: "pop", loopMotion: "pulse", exit: "zoom" },
  film: { enter: "focus", fx: "vignette", exit: "focus" },
  fly: { enter: "left", exit: "right" },
};
type Card = { id: string; name: string; group: string; patch: Partial<Clip> };
const cards: Card[] = (Object.keys(catalog) as Group[]).flatMap((group) =>
  Object.entries(catalog[group]).map(([id, name]) => {
    const patch: Partial<Clip> =
      group === "title"
        ? {
            kind: "text",
            track: id === "caption" ? "caption" : "title",
            fontSize: id === "caption" ? 48 : 84,
            titleStyle: id,
            text:
              id === "counter"
                ? "1280 万"
                : id === "highlight"
                  ? "点亮关键词"
                  : id === "caption"
                    ? "在此输入字幕"
                    : id === "plain"
                      ? "在此输入标题"
                      : name,
          }
        : group === "graphic"
          ? {
              kind: "shape",
              track: "motion",
              width: 380,
              height: ["box", "prism", "check", "loading"].includes(id)
                ? 380
                : 220,
              ...(["circle", "rect", "line"].includes(id)
                ? {
                    shape: id,
                    animation:
                      id === "line"
                        ? "zoom"
                        : id === "circle"
                          ? "pulse"
                          : "wipe",
                  }
                : {
                    graphic: id,
                    data:
                      id === "callout"
                        ? "重点标记"
                        : ["ring", "meter"].includes(id)
                          ? "76"
                          : "24,60,48,95,72",
                  }),
            }
          : group === "combo"
            ? combos[id]
            : { [group === "loop" ? "loopMotion" : group]: id };
    return { id: group + "/" + id, name, group: labels[group], patch };
  }),
);
function Sample({ item }: { item: Card }) {
  const [active, hover] = useState(false),
    [f, tick] = useState(15);
  useEffect(() => {
    if (!active) {
      tick(15);
      return;
    }
    const start = performance.now();
    const timer = setInterval(
      () => tick(Math.floor((performance.now() - start) * 0.03) % 60),
      40,
    );
    return () => clearInterval(timer);
  }, [active]);
  const c = {
    ...item.patch,
    duration: 60,
    enterFrames: 26,
    exitFrames: 28,
    width: 86,
    height: 55,
    period: 60,
  } as Clip;
  const art = (b: boolean) => (
    <div className={b ? "scenery dawn" : "scenery"}>
      {/* 暗房光学质感微缩场景（摒弃高饱和青绿山峰贴片） */}
      <svg viewBox="0 0 150 84" preserveAspectRatio="xMidYMid slice">
        <circle
          cx={b ? 108 : 46}
          cy={b ? 28 : 32}
          r={15}
          fill={b ? "#E2B986" : "#D6D3CB"}
          fillOpacity={b ? 0.72 : 0.45}
        />
        <path
          d={b ? "M0 64L66 24L124 72H0Z" : "M0 70L84 24L150 74Z"}
          fill={b ? "#5B463F" : "#2D3842"}
        />
        <path
          d={b ? "M0 50Q64 38 150 82H0Z" : "M0 73Q76 76 150 40V84H0Z"}
          fill={b ? "#3A2F2C" : "#1F262C"}
        />
        <path
          d="M0 75Q75 65 150 70V85H0Z"
          fill={b ? "#1F1B1A" : "#15181C"}
        />
      </svg>
    </div>
  );
  const view = c.transition ? presentation(c.transition, 150, 84) : null;
  const Show = view?.component as React.ComponentType<any>;
  return (
    <div
      className="sample"
      onMouseEnter={() => hover(true)}
      onMouseLeave={() => hover(false)}
      onFocus={() => hover(true)}
    >
      {view ? (
        <div className="miniCut">
          {[false, true].map((b) => (
            <Show
              key={String(b)}
              passedProps={view.props}
              presentationDirection={b ? "entering" : "exiting"}
              presentationDurationInFrames={42}
              presentationProgress={active ? Math.min(1, f / 42) : 0.44}
              onElementImage={() => {}}
              onUnmount={() => {}}
              bothEnteringAndExiting={false}
            >
              {art(b)}
            </Show>
          ))}
        </div>
      ) : (
        <div
          className="miniArt"
          style={motionStyle(
            c,
            item.group === "出场" && !active ? 49 : f,
            60,
            30,
          )}
        >
          {c.graphic ? (
            <Graphic c={c} f={f} fps={30} thumb />
          ) : c.shape ? (
            <div
              className={"form " + c.shape}
              style={{ transform: `scale(${0.7 + (f % 30) / 100})` }}
            />
          ) : c.kind === "text" ? (
            <div style={{ fontSize: 17 }}>
              <Lettering c={c} f={f} fps={30} />
            </div>
          ) : c.fx ? (
            art(false)
          ) : (
            <div className="emblem">
              <span className="emblemGlyph">Aa</span>
              <span className="emblemTag">{item.group}</span>
            </div>
          )}
          <Overlay c={c} f={f} fps={30} />
        </div>
      )}
    </div>
  );
}
const starsKey = "avs:starred-effects";
export function Gallery({
  tab,
  t,
  frame,
  c,
  notify,
  apply,
  add,
  patch,
}: {
  tab: string;
  t: Timeline;
  frame: number;
  c?: Clip;
  notify: (x: string) => void;
  apply: (c: Clip, p: Partial<Clip>, label: string, seek: number) => void;
  add: (p: Partial<Clip>) => void;
  patch: (p: Partial<Clip>) => void;
}) {
  const [group, filter] = useState("全部"),
    [q, query] = useState(""),
    [stars, star] = useState<string[]>(() => {
      try {
        return JSON.parse(localStorage.getItem(starsKey) || "[]");
      } catch {
        return [];
      }
    }),
    [shared, share] = useState<Card[]>([]);
  const load = () =>
    api("effects")
      .then((r) => share(r.shared.map((x: Card) => ({ ...x, group: "共享" }))))
      .catch(() => notify("共享预设读取失败，请检查工作台服务"));
  useEffect(() => {
    void load();
  }, []);
  const groups =
    tab === "动效" ? ["入场", "出场", "循环", "组合", "组件", "共享"] : [tab];
  const matches = [...cards, ...shared].filter(
    (x) =>
      (q || group === "收藏" || groups.includes(x.group)) &&
      (group === "收藏"
        ? stars.includes(x.id)
        : group === "全部" || group === x.group) &&
      (x.name + x.group + x.id).toLowerCase().includes(q.toLowerCase()),
  );
  const clips = t.clips.filter((x) => !["pending", "audio"].includes(x.kind));
  const pairs = clips
    .flatMap((b) => {
      const a = clips.find(
        (x) => x.track === b.track && x.start + x.duration === b.start,
      );
      return a && Math.min(a.duration, b.duration) >= 2 ? [{ a, b }] : [];
    })
    .sort((x, y) => Math.abs(x.b.start - frame) - Math.abs(y.b.start - frame));
  const pair = c
    ? pairs.find((x) => x.b.id === c.id) || pairs.find((x) => x.a.id === c.id)
    : pairs.find((x) => x.b.track === "video");
  function useCard(item: Card) {
    const x = item.patch;
    if (x.kind) {
      add({ ...x, name: item.name });
      return;
    }
    if (x.transition && x.transition !== "none") {
      if (!pair) return notify("请选中同轨首尾相接的两个画面之一");
      const { a, b } = pair;
      if (
        a.locked ||
        b.locked ||
        t.tracks.find((tr) => tr.id === b.track)?.locked
      )
        return notify("请先解除剪辑点两侧的锁定");
      const n = Math.min(
        a.duration,
        b.duration,
        x.transitionFrames || b.transitionFrames || Math.round(t.fps * 0.6),
      );
      apply(
        b,
        { ...x, previous: a.id, transitionFrames: n },
        item.name,
        b.start + Math.floor(n / 2),
      );
      return;
    }
    if (!c || ["pending", "audio"].includes(c.kind))
      return notify("请先选中画面、文字或动效片段");
    if (c.locked) return notify("选中片段已锁定");
    apply(
      c,
      { ...x, ...(x.enter || x.loopMotion ? { animation: "none" } : {}) },
      item.name,
      x.exit && !x.enter
        ? c.start + c.duration - Math.min(c.duration, 8)
        : x.enter
          ? c.start + Math.min(6, c.duration - 1)
          : Math.min(c.start + c.duration - 1, Math.max(frame, c.start)),
    );
  }
  async function publish() {
    if (!c) return;
    const name = prompt("给这组效果命名，供其他项目复用");
    if (!name?.trim()) return;
    const keys =
      "transition transitionFrames transitionMode enter exit loopMotion enterFrames exitFrames period fx strength ease curve damping stiffness animation fadeIn fadeOut blur".split(
        " ",
      );
    const patch = Object.fromEntries(
      Object.entries(c).filter(([k, v]) => keys.includes(k) && v !== "none"),
    );
    if (!Object.keys(patch).length) return notify("请先为片段添加效果");
    try {
      await api("publish", { name, patch });
      await load();
      query("");
      filter("共享");
      notify("已添加到共享效果库");
    } catch (e) {
      notify(String(e));
    }
  }
  return (
    <>
      <div className="search">
        <Search size={16} strokeWidth={1.75} aria-hidden="true" />
        <input
          value={q}
          placeholder="搜索全部效果和模板"
          onChange={(e) => {
            query(e.target.value);
            filter("全部");
          }}
        />
        <button
          className={group === "收藏" ? "active" : ""}
          title="我的收藏"
          onClick={() => filter(group === "收藏" ? "全部" : "收藏")}
        >
          <Star size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
      {tab === "动效" && (
        <div className="groups categories">
          {["全部", ...groups].map((x) => (
            <button
              key={x}
              className={x === group ? "on" : ""}
              onClick={() => {
                query("");
                filter(x);
              }}
            >
              {x}
            </button>
          ))}
        </div>
      )}
      {tab === "转场" && (
        <div className="joinInfo">
          {pair ? (
            <>
              <strong>
                {pair.a.name || pair.a.text} → {pair.b.name || pair.b.text}
              </strong>
              <small>
                {clock(pair.b.start, t.fps)} · 前镜头末帧过渡到后镜头
              </small>
            </>
          ) : (
            "选择同一轨道上首尾相接的画面"
          )}
        </div>
      )}
      <div className="line">
        <small>
          {group === "收藏"
            ? group
            : q
              ? "搜索结果"
              : group === "全部"
                ? tab
                : group}{" "}
          · {matches.length}
        </small>
        {tab === "动效" && (
          <button
            title="将选中片段的效果存入共享库"
            disabled={!c}
            onClick={publish}
          >
            <BookmarkPlus size={16} strokeWidth={1.75} aria-hidden="true" />
            保存组合
          </button>
        )}
        {tab === "转场" && pair?.b.transition && (
          <button
            onClick={() =>
              apply(pair.b, { transition: "none" }, "移除转场", pair.b.start)
            }
          >
            移除转场
          </button>
        )}
        {tab === "特效" && c && (
          <button onClick={() => patch({ fx: "none", blur: 0 })}>
            清除特效
          </button>
        )}
      </div>
      <div className="grid gallery">
        {matches.map((x) => {
          const liked = stars.includes(x.id);
          return (
            <div className="effect" key={x.id}>
              <button
                className="effectCard"
                aria-label={x.name}
                title={x.name}
                onClick={() => useCard(x)}
              >
                <Sample item={x} />
                <span>{x.name}</span>
              </button>
              <button
                className={"favorite " + (liked ? "active" : "")}
                title={(liked ? "取消收藏" : "收藏") + x.name}
                onClick={() => {
                  const next = liked
                    ? stars.filter((a) => a !== x.id)
                    : [...stars, x.id];
                  star(next);
                  try {
                    localStorage.setItem(starsKey, JSON.stringify(next));
                  } catch {
                    notify("浏览器无法保存收藏");
                  }
                }}
              >
                <Star
                  size={16}
                  strokeWidth={1.75}
                  fill={liked ? "currentColor" : "none"}
                  aria-hidden="true"
                />
              </button>
            </div>
          );
        })}
      </div>
      {!matches.length && (
        <p>
          {group === "收藏"
            ? "点击卡片星标收藏效果"
            : group === "共享"
              ? "选中有效果的片段，点击保存组合"
              : "没有匹配的效果"}
        </p>
      )}
    </>
  );
}
export function MotionControls({
  c,
  patch,
  num,
  field,
}: {
  c: Clip;
  patch: (x: Partial<Clip>) => void;
  num: (
    label: string,
    key: string,
    initial: number,
    factor: number,
    unit: string,
    keyframe: boolean,
  ) => React.ReactNode;
  field: (
    label: string,
    key: string,
    base: string,
  ) => React.InputHTMLAttributes<HTMLInputElement>;
}) {
  const select = (
    label: string,
    key: keyof Motion,
    items: Record<string, string>,
  ) => (
    <label className="line">
      {label}
      <select
        aria-label={label}
        disabled={key === "ease" && curveLocked}
        value={String(c[key] || (key === "ease" ? "linear" : "none"))}
        onChange={(e) => patch({ [key]: e.target.value })}
      >
        {key !== "ease" && <option value="none">无</option>}
        {Object.entries(items).map(([v, s]) => (
          <option key={v} value={v}>
            {s}
          </option>
        ))}
      </select>
    </label>
  );
  const [dragCurve, setDragCurve] = useState<number[]>();
  const a = dragCurve || c.curve || [0.25, 0.1, 0.25, 1];
  const curveLocked = c.fieldLocks?.some(group =>
    (group === "position" ? ["x", "y"] : group === "volume" ? ["volume"] : [])
      .some(key => (c.keyframes?.[key]?.length || 0) > 1));
  const point = (e: React.PointerEvent<SVGCircleElement>, i: number) => {
    const matrix = e.currentTarget.ownerSVGElement!.getScreenCTM()!;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    const unit = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 100) / 100;
    const next = [...a];
    next[i] = unit((p.x - 10) / 200);
    next[i + 1] = unit((80 - p.y) / 70);
    return next;
  };
  return (
    <div className="motionPanel">
      {c.transition && (
        <details open>
          <summary>镜头转场</summary>
          {select("方式", "transition", catalog.transition)}
          <label className="line">
            前镜头
            <select
              aria-label="前镜头"
              value={c.transitionMode || "hold"}
              onChange={(e) => patch({ transitionMode: e.target.value })}
            >
              <option value="hold">定格末帧</option>
              <option value="motion">重叠尾段</option>
            </select>
          </label>
          {num("过渡时长", "transitionFrames", 18, 1, "帧", false)}
          <p>
            {c.transitionMode === "motion"
              ? "复用前镜头最后一段动态画面，两侧同时运动"
              : "从前镜头末帧过渡"}
            ，保留原声和总时长
          </p>
        </details>
      )}
      {c.kind === "text" && (
        <>
          {select("文字样式", "titleStyle", catalog.title)}
          {c.titleStyle === "highlight" && (
            <label className="field">
              关键词
              <input {...field("关键词", "keyword", c.keyword || "")} />
            </label>
          )}
        </>
      )}
      {c.graphic &&
        ["bars", "trend", "ring", "meter", "callout"].includes(c.graphic) && (
          <label className="field">
            {c.graphic === "callout"
              ? "标注内容"
              : "数据（0–100，多项用逗号分隔）"}
            <input {...field("数据", "data", c.data || "")} />
          </label>
        )}
      <details open>
        <summary>动效与特效</summary>
        {select("入场", "enter", catalog.enter)}
        {(c.enter || c.graphic || c.titleStyle) &&
          num(
            "入场时长",
            "enterFrames",
            c.graphic || c.titleStyle ? 30 : 15,
            1,
            "帧",
            false,
          )}
        {select("出场", "exit", catalog.exit)}
        {c.exit && num("出场时长", "exitFrames", 15, 1, "帧", false)}
        {select("循环", "loopMotion", catalog.loop)}
        {c.loopMotion && num("循环周期", "period", 60, 1, "帧", false)}
        {select("特效", "fx", catalog.fx)}
        {c.fx && num("强度", "strength", 0.75, 100, "%", true)}
        <button
          className="tint"
          onClick={() =>
            patch({
              enter: "none",
              exit: "none",
              loopMotion: "none",
              animation: "none",
              fx: "none",
              blur: 0,
            })
          }
        >
          清除动效和特效
        </button>
      </details>
      <details open>
        <summary>缓动曲线</summary>
        {select("插值", "ease", curves)}
        <svg className="curve" viewBox="0 0 220 90">
          <path
            stroke="rgba(255,255,255,0.12)"
            fill="none"
            d="M10 10H210V80H10ZM10 45H210M110 10V80M10 80L210 10"
          />
          <polyline
            fill="none"
            stroke="#E05A47"
            strokeWidth="2"
            points={Array.from(
              { length: 101 },
              (_, i) => `${10 + i * 2},${80 - ease({ ...c, curve: a }, i / 100) * 70}`,
            ).join(" ")}
          />
          {c.ease === "bezier" && [0, 2].map(i => {
            const cx = 10 + a[i] * 200, cy = 80 - a[i+1] * 70;
            return <g key={i}>
              <line x1={i ? 210 : 10} y1={i ? 10 : 80} x2={cx} y2={cy} stroke="#8A8A93" />
              <circle data-knot={i} cx={cx} cy={cy} r="6" fill={i ? "#E2A857" : "#E05A47"}
                stroke="#ECEAE4" strokeWidth="1.5"
                style={{ touchAction: "none", cursor: curveLocked ? "not-allowed" : "grab" }}
                onPointerDown={e => {
                  if (curveLocked || e.currentTarget.closest("fieldset:disabled") || e.button !== 0) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={e => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) setDragCurve(point(e, i));
                }}
                onLostPointerCapture={() => setDragCurve(undefined)}
                onPointerUp={e => {
                  if (!e.currentTarget.hasPointerCapture(e.pointerId) || !dragCurve) return;
                  patch({curve: point(e, i)});
                  setDragCurve(undefined);
                }} />
            </g>;
          })}
        </svg>
        {c.ease === "bezier" &&
          a.map((v, i) => (
            <label className="line" key={i}>
              {["X1", "Y1", "X2", "Y2"][i]}
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                disabled={curveLocked}
                defaultValue={v}
                key={v}
                onPointerUp={(e) =>
                  patch({
                    curve: a.map((n, j) =>
                      i === j ? +e.currentTarget.value : n,
                    ),
                  })
                }
                onKeyUp={(e) =>
                  patch({
                    curve: a.map((n, j) =>
                      i === j ? +e.currentTarget.value : n,
                    ),
                  })
                }
              />
              {v.toFixed(2)}
            </label>
          ))}
        {c.ease === "spring" && (
          <>
            {num("阻尼", "damping", 12, 1, "", false)}
            {num("刚度", "stiffness", 140, 1, "", false)}
          </>
        )}
      </details>
    </div>
  );
}
