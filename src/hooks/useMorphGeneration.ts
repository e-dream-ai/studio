import Bugsnag from "@bugsnag/js";
import { useMutation } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { useMorphStore } from "@/stores/morph.store";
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
  toTakeKeyframes,
} from "../utils/morph-params";
import { nameFromPrompt } from "../utils/project-names";

const startMorph = async () => {
  const { keyframes, settings, recordTake } = useMorphStore.getState();
  if (!isMorphReady(keyframes)) return;

  const { data } = await axiosClient.post<ApiResponse<{ dream: Dream }>>(
    "/v1/dream",
    {
      name:
        nameFromPrompt(firstMorphPromptOf(keyframes, settings)) ||
        `Morph of ${keyframes.length} images`,
      prompt: JSON.stringify(buildMorphAlgoParams(keyframes, settings)),
    },
    { headers: JSON_HEADERS },
  );
  const dreamUuid = data.data?.dream?.uuid;
  if (!dreamUuid) throw new Error("No dream UUID returned from API");
  recordTake({
    dreamUuid,
    status: "queue",
    createdAt: Date.now(),
    keyframes: toTakeKeyframes(keyframes),
    settings,
  });
};

export function useMorphGeneration() {
  const { mutate, isPending } = useMutation({
    mutationFn: startMorph,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: userKeys.all() }),
    onError: (error) => {
      Bugsnag.notify(error);
      toast.error("Could not start the morph.");
    },
  });

  return { render: mutate, isSubmitting: isPending };
}
