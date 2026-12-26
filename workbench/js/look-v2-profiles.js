/** 详情页内容全部来自后端 `page`（tools/look_pages.py）。这里只补页面要用的显示字段，不写任何一条的内容。 */

const KIND = { style: "风格", effect: "动效", craft: "手法", tech: "实现技术" };

/** 画面从哪来、能不能用，一句话说清。 */
const sourceLabel = (c) => [c.originName, c.grade === "film" ? "" : c.gradeName].filter(Boolean).join(" · ");

function dress(c) {
  return {
    ...c,
    sourceLabel: sourceLabel(c),
    availableAspects: c.aspects?.length ? c.aspects : ["16:9"],
    segments: (c.segments || []).map((s, i) => ({ id: `seg${i + 1}`, ...s })),
    imageUrl: c.imageUrl || (c.mediaType === "image" ? c.posterUrl : ""),
  };
}

export function buildProfile(d) {
  const page = d.page;
  const cases = page.cases.map(dress);
  return {
    ...page,
    kindName: KIND[page.kind] || "",
    cases,
    variants: page.variants.map(dress),
    nearStyles: page.nearStyles.map(dress),
    hasSample: Boolean(d.sample),
  };
}

export const findProfileCase = (p, id) => [...p.cases, ...p.variants, ...p.nearStyles].find((c) => c.id === id) || null;
