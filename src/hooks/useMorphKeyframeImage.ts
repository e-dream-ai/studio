import { useCallback } from "react";
import type { ResizeOptions } from "@infinidream/shared/types/image.types";
import { useMorphStore } from "@/stores/morph.store";
import type { MorphKeyframe } from "@/constants/morph-options";
import { sizedImageUrl } from "../utils/sized-image";
import { useDreamImageSrc } from "./useDreamImageSrc";

export function useMorphKeyframeImage(
  { id, dreamUuid, imageUrl }: MorphKeyframe,
  size?: ResizeOptions,
) {
  const onResolved = useCallback(
    (fresh: string) =>
      useMorphStore.getState().updateKeyframe(id, { imageUrl: fresh }),
    [id],
  );
  const { src, onError } = useDreamImageSrc({
    dreamUuid,
    imageUrl,
    onResolved,
  });

  return { src: size ? sizedImageUrl(src, size) : src, onError };
}
