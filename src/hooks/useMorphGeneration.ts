import { useCallback, useState } from "react";
import Bugsnag from "@bugsnag/js";
import { toast } from "react-toastify";
import { useMorphStore } from "@/stores/morph.store";
import type { MorphClip } from "@/constants/morph-options";
import { axiosClient } from "@infinidream/shared/client/axios.client";
import { JSON_HEADERS } from "@infinidream/shared/constants/auth.constants";
import queryClient from "@infinidream/shared/api/query-client";
import type { ApiResponse } from "@infinidream/shared/types/api.types";
import type { Dream } from "@infinidream/shared/types/dream.types";
import { userKeys } from "@infinidream/shared/api/user/user.keys";
import {
  buildMorphAlgoParams,
  firstMorphPromptOf,
  isMorphReady,
  morphClipNames,
  toTakeKeyframes,
} from "../utils/morph-params";
import { nameFromMorphPrompt } from "../utils/morph-presets";

// Same cap as the flow: a big playlist shouldn't fire every request at once.
const GENERATE_CONCURRENCY = 4;

const startMorph = async (
  { id, keyframes, settings }: MorphClip,
  clipName: string,
) => {
  const prompted = nameFromMorphPrompt(firstMorphPromptOf(keyframes, settings));
  const { data } = await axiosClient.post<ApiResponse<{ dream: Dream }>>(
    "/v1/dream",
    {
      name: prompted ? clipName : `Morph of ${keyframes.length} images`,
      prompt: JSON.stringify(buildMorphAlgoParams(keyframes, settings)),
    },
    { headers: JSON_HEADERS },
  );
  const dreamUuid = data.data?.dream?.uuid;
  if (!dreamUuid) throw new Error("No dream UUID returned from API");
  useMorphStore.getState().recordTake(id, {
    dreamUuid,
    status: "queue",
    createdAt: Date.now(),
    keyframes: toTakeKeyframes(keyframes),
    settings,
  });
};

export function useMorphGeneration() {
  const [isSubmitting, setIsSubmitting] = useState(false);

  const render = useCallback(async (targets: readonly MorphClip[]) => {
    const { clips } = useMorphStore.getState();
    const names = morphClipNames(clips);
    const queue = clips.flatMap((clip, index) =>
      targets.some(({ id }) => id === clip.id) && isMorphReady(clip.keyframes)
        ? [{ clip, name: names[index] ?? "" }]
        : [],
    );
    if (queue.length === 0) return;

    setIsSubmitting(true);
    try {
      let cursor = 0;
      const worker = async () => {
        while (cursor < queue.length) {
          const next = queue[cursor++];
          if (!next) return;
          try {
            await startMorph(next.clip, next.name);
          } catch (error) {
            Bugsnag.notify(error as Error);
            toast.error(`Could not start ${next.name}.`);
          }
        }
      };
      await Promise.all(
        Array.from(
          { length: Math.min(GENERATE_CONCURRENCY, queue.length) },
          worker,
        ),
      );
      await queryClient.invalidateQueries({ queryKey: userKeys.all() });
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  return { render, isSubmitting };
}
