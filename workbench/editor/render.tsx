import { Composition, registerRoot, getInputProps } from "remotion";
import { Film, type Props } from "./composition";
function Root() {
  const p = getInputProps() as Props;
  const t = p.timeline;
  return (
    <Composition
      id="Edit"
      component={Film}
      defaultProps={p}
      width={t.width}
      height={t.height}
      fps={t.fps}
      durationInFrames={t.duration}
    />
  );
}
registerRoot(Root);
