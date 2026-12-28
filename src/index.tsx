import React from "react";
import { Composition, registerRoot } from "remotion";
import { MASTER_VIDEO } from "@winplaybox/video-core/core";
import { VersusSplitComposition, VersusSplitSchema, versusSplitDuration } from "@winplaybox/style-kinetic-explainer";
import { CHANNEL, resolve } from "./channel";

const demo = resolve(1);
const Root: React.FC = () => (
  <Composition
    id={CHANNEL.composition}
    component={VersusSplitComposition}
    schema={VersusSplitSchema}
    width={MASTER_VIDEO.width}
    height={MASTER_VIDEO.height}
    fps={MASTER_VIDEO.fps}
    durationInFrames={versusSplitDuration(demo)}
    defaultProps={demo}
    calculateMetadata={({ props }) => ({ durationInFrames: versusSplitDuration(props) })}
  />
);
registerRoot(Root);
