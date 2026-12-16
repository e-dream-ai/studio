import { useCallback } from "react";
import Bugsnag from "@bugsnag/js";
import { toast } from "react-toastify";
import { v4 as uuidv4 } from "uuid";
import { useMorphStore } from "@/stores/morph.store";
import { useUploadImageDream } from "@infinidream/shared/api/dream/mutation/useUploadImageDream";
import type { Dream } from "@infinidream/shared/types/dream.types";
import { MORPH_MAX_KEYFRAMES } from "@/constants/morph-options";
import { dreamImageUrl } from "../utils/resolve-dream-media";
import type { GeneratedFrameDream } from "../components/generate-reference-frames-modal";

const FAILED_UPLOAD_LINGER_MS = 6000;
const LIMIT_TOAST_ID = "morph-keyframe-limit";

const takeFreeSlots = <Item>(items: readonly Item[]): Item[] => {
  const free = MORPH_MAX_KEYFRAMES - useMorphStore.getState().keyframes.length;
  if (items.length > free) {
    toast.info(`A morph takes up to ${MORPH_MAX_KEYFRAMES} images.`, {
      toastId: LIMIT_TOAST_ID,
    });
  }
  return items.slice(0, Math.max(free, 0));
};

export const addDreamsAsKeyframes = (dreams: readonly Dream[]) => {
  const { keyframes, addKeyframes } = useMorphStore.getState();
  const present = new Set(keyframes.map((keyframe) => keyframe.dreamUuid));
  addKeyframes(
    takeFreeSlots(dreams.filter((dream) => !present.has(dream.uuid))).map(
      (dream) => ({
        id: uuidv4(),
        dreamUuid: dream.uuid,
        imageUrl: dreamImageUrl(dream),
        name: dream.name,
        prompt: "",
      }),
    ),
  );
};

export const addGeneratedKeyframe = (dream: GeneratedFrameDream) =>
  useMorphStore.getState().addKeyframes(
    takeFreeSlots([dream]).map(({ uuid, name }) => ({
      id: uuidv4(),
      dreamUuid: uuid,
      imageUrl: "",
      name,
      prompt: "",
      uploadStatus: "uploading",
      uploadProgress: 0,
    })),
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
