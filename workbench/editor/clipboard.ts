import { uuid } from "./api";
import type { Clip } from "./composition";

// Keep internal links, never point a pasted clip back at a source clip.
export function cloneClips(source: Clip[], frame: number): Clip[] {
  const ids = new Map(source.map(x => [x.id, uuid()]));
  const groups = new Map<string, string>();
  const offset = frame - Math.min(...source.map(x => x.start));
  return structuredClone(source).map(x => {
    x.id = ids.get(x.id)!;
    x.start += offset;
    x.name = (x.name || "片段") + " 副本";
    x.locked = false;
    if (x.group) {
      if (!groups.has(x.group)) groups.set(x.group, uuid());
      x.group = groups.get(x.group);
    }
    if (x.previous && ids.has(x.previous)) {
      x.previous = ids.get(x.previous);
    } else {
      delete x.previous;
      delete x.transition;
      delete x.transitionFrames;
      delete x.transitionMode;
    }
    return x;
  });
}
