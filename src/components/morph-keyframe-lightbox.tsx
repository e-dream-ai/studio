import { selectActiveClip, useMorphStore } from "@/stores/morph.store";
import type { MorphKeyframe } from "@/constants/morph-options";
import { stepLightboxIndex } from "@infinidream/shared/utils/lightbox.util";
import { useMorphKeyframeImage } from "../hooks/useMorphKeyframeImage";
import { ImageDetails } from "./image-details";
import { StudioLightbox } from "./studio-lightbox";

interface MorphKeyframeLightboxProps {
  openId: string;
  onOpenChange: (id: string | null) => void;
  onRemix: () => void;
}

function LightboxImage({ keyframe }: { keyframe: MorphKeyframe }) {
  const image = useMorphKeyframeImage(keyframe);
  return <img src={image.src} alt={keyframe.name} onError={image.onError} />;
}

export function MorphKeyframeLightbox({
  openId,
  onOpenChange,
  onRemix,
}: MorphKeyframeLightboxProps) {
  const keyframes = useMorphStore((s) => selectActiveClip(s).keyframes);
  const index = keyframes.findIndex((keyframe) => keyframe.id === openId);
  const keyframe = keyframes[index];
  if (!keyframe) return null;

  const close = () => onOpenChange(null);
  const step = (delta: number) => {
    const next = stepLightboxIndex(index, delta, keyframes.length);
    if (next !== null) onOpenChange(keyframes[next]?.id ?? null);
  };

  return (
    <StudioLightbox
      index={index}
      count={keyframes.length}
      name={keyframe.name}
      onClose={close}
      onStep={step}
      label="Image preview"
      prevUrl={keyframes[index - 1]?.imageUrl}
      nextUrl={keyframes[index + 1]?.imageUrl}
      details={
        keyframe.dreamUuid && !keyframe.uploadStatus ? (
          <ImageDetails
            dreamUuid={keyframe.dreamUuid}
            name={keyframe.name}
            onRemix={() => {
              close();
              onRemix();
            }}
            onDelete={() => {
              useMorphStore.getState().removeKeyframe(keyframe.id);
              close();
            }}
          />
        ) : undefined
      }
    >
      <LightboxImage key={keyframe.id} keyframe={keyframe} />
    </StudioLightbox>
  );
}
