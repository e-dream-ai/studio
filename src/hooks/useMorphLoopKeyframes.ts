import { useEffect, useRef } from "react";
import axios from "axios";
import Bugsnag from "@bugsnag/js";
import { useMorphStore } from "@/stores/morph.store";
import { getDreamResponse } from "@infinidream/shared/api/dream/query/useDream";
import { axiosClient } from "@infinidream/shared/client/axios.client";
import { JSON_HEADERS } from "@infinidream/shared/constants/auth.constants";
import type { ApiResponse } from "@infinidream/shared/types/api.types";
import type { Keyframe } from "@infinidream/shared/types/keyframe.types";
import { wait } from "@infinidream/shared/utils/function.util";
import { unmarkedMorphLoops } from "../utils/morph-params";

const RETRY_DELAY_MS = 5000;
const MAX_TRIES = 3;

const isGone = (err: unknown) =>
  axios.isAxiosError(err) && err.response?.status === 404;

const createKeyframe = async (name: string): Promise<string> => {
  const { data } = await axiosClient.post<ApiResponse<{ keyframe: Keyframe }>>(
    "/v1/keyframe",
    { name },
    { headers: JSON_HEADERS },
  );
  const uuid = data.data?.keyframe?.uuid;
  if (!uuid) throw new Error("No keyframe UUID returned from API");
  return uuid;
};

/**
 * Tell players which takes are loops. They repeat a dream (the playlist's
 * "loops") only when it starts and ends on the same keyframe, so each looping
 * take gets one of its own: dreams that share a keyframe are swapped for one
 * another at random. Keyframes a dream already has are left alone.
 *
 * Takes from before this get theirs when their project is opened.
 */
export function useMorphLoopKeyframes(enabled: boolean) {
  const pendingKey = useMorphStore((s) =>
    unmarkedMorphLoops(s.clips).join(","),
  );
  const enabledRef = useRef(enabled);
  const isRunningRef = useRef(false);
  // Kept across tries, so a failed update doesn't leave a second keyframe.
  const createdRef = useRef(new Map<string, string>());
  const givenUpRef = useRef(new Set<string>());

  useEffect(() => {
    enabledRef.current = enabled;
    return () => {
      enabledRef.current = false;
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !pendingKey || isRunningRef.current) return;

    const mark = async (dreamUuid: string) => {
      const dream = (await getDreamResponse(dreamUuid)).data?.dream;
      if (!dream) throw new Error("No dream returned from API");
      if (!dream.startKeyframe && !dream.endKeyframe) {
        const keyframe =
          createdRef.current.get(dreamUuid) ??
          (await createKeyframe(`kf_${dream.name || "H3"} loop`));
        createdRef.current.set(dreamUuid, keyframe);
        await axiosClient.put(
          `/v1/dream/${dreamUuid}`,
          { startKeyframe: keyframe, endKeyframe: keyframe },
          { headers: JSON_HEADERS },
        );
      }
      useMorphStore.getState().markTakeLoop(dreamUuid);
    };

    const markWithRetries = async (dreamUuid: string) => {
      for (let tries = 1; enabledRef.current; tries++) {
        try {
          return await mark(dreamUuid);
        } catch (err) {
          if (isGone(err) || tries === MAX_TRIES) {
            givenUpRef.current.add(dreamUuid);
            if (!isGone(err)) Bugsnag.notify(err as Error);
            return;
          }
          await wait(RETRY_DELAY_MS * tries);
        }
      }
    };

    void (async () => {
      isRunningRef.current = true;
      try {
        // Read again each time: a render may have started meanwhile.
        while (enabledRef.current) {
          const next = unmarkedMorphLoops(useMorphStore.getState().clips).find(
            (uuid) => !givenUpRef.current.has(uuid),
          );
          if (!next) return;
          await markWithRetries(next);
        }
      } finally {
        isRunningRef.current = false;
      }
    })();
  }, [enabled, pendingKey]);
}
