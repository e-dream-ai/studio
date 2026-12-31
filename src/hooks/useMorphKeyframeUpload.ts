import { useCallback } from "react";
import Bugsnag from "@bugsnag/js";
import { toast } from "react-toastify";
import { v4 as uuidv4 } from "uuid";
import { selectActiveClip, useMorphStore } from "@/stores/morph.store";
import { useUploadImageDream } from "@infinidream/shared/api/dream/mutation/useUploadImageDream";
import type { Dream } from "@infinidream/shared/types/dream.types";
import { MORPH_MAX_KEYFRAMES } from "@/constants/morph-options";
import { dreamImageUrl } from "../utils/resolve-dream-media";
import type { GeneratedFrameDream } from "../components/generate-reference-frames-modal";

const FAILED_UPLOAD_LINGER_MS = 6000;
const LIMIT_TOAST_ID = "morph-keyframe-limit";

type ClipId = string | null | undefined;

const keyframesOf = (clipId: ClipId) => {
  const s = useMorphStore.getState();
  return (s.clips.find((clip) => clip.id === clipId) ?? selectActiveClip(s))
    .keyframes;
};

const takeFreeSlots = <Item>(
  items: readonly Item[],
  clipId?: ClipId,
): Item[] => {
  const free = MORPH_MAX_KEYFRAMES - keyframesOf(clipId).length;
  if (items.length > free) {
    toast.info(`A morph takes up to ${MORPH_MAX_KEYFRAMES} images.`, {
      toastId: LIMIT_TOAST_ID,
    });
  }
  return items.slice(0, Math.max(free, 0));
};

export const addDreamsAsKeyframes = (
  dreams: readonly Dream[],
  clipId?: ClipId,
) => {
  const present = new Set(
    keyframesOf(clipId).map((keyframe) => keyframe.dreamUuid),
  );
  const fresh = dreams.filter((dream) => !present.has(dream.uuid));
  useMorphStore.getState().addKeyframes(
    takeFreeSlots(fresh, clipId).map((dream) => ({
      id: uuidv4(),
      dreamUuid: dream.uuid,
      imageUrl: dreamImageUrl(dream),
      name: dream.name,
      prompt: "",
    })),
    clipId,
  );
};

export const addGeneratedKeyframe = (
  dream: GeneratedFrameDream,
  clipId?: ClipId,
) =>
  useMorphStore.getState().addKeyframes(
    takeFreeSlots([dream], clipId).map(({ uuid, name }) => ({
      id: uuidv4(),
      dreamUuid: uuid,
      imageUrl: "",
      name,
      prompt: "",
      uploadStatus: "uploading",
      uploadProgress: 0,
    })),
    clipId,
  );

export function useMorphKeyframeUpload() {
  const { mutateAsync: uploadDream } = useUploadImageDream();

  return useCallback(
    async (files: readonly File[]) => {
      const { addKeyframes, updateKeyframe, removeKeyframe } =
        useMorphStore.getState();
      const uploads = takeFreeSlots(files).map((file) => ({
        file,
        id: uuidv4(),
        objectUrl: URL.createObjectURL(file),
      }));
      addKeyframes(
        uploads.map(({ file, id, objectUrl }) => ({
          id,
          imageUrl: objectUrl,
          name: file.name.replace(/\.[^.]+$/, ""),
          prompt: "",
          uploadStatus: "uploading",
          uploadProgress: 0,
        })),
      );

      await Promise.all(
        uploads.map(async ({ file, id, objectUrl }) => {
          try {
            const result = await uploadDream({
              file,
              onProgress: (uploadProgress) =>
                updateKeyframe(id, { uploadProgress }),
              onUploadComplete: (dreamUuid) =>
                updateKeyframe(id, {
                  dreamUuid,
                  uploadStatus: undefined,
                  uploadProgress: undefined,
                }),
            });
            updateKeyframe(id, {
              imageUrl: result.imageUrl,
              name: result.name,
            });
            URL.revokeObjectURL(objectUrl);
          } catch (error) {
            Bugsnag.notify(error as Error);
            updateKeyframe(id, {
              uploadStatus: "failed",
              uploadProgress: undefined,
            });
            window.setTimeout(() => {
              removeKeyframe(id);
              URL.revokeObjectURL(objectUrl);
            }, FAILED_UPLOAD_LINGER_MS);
          }
        }),
      );
    },
    [uploadDream],
  );
}
