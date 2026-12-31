import { useDreamPreviewFrame } from "@infinidream/shared/api/dream/query/useDreamPreviewFrame";
import type { MorphTake } from "@/constants/morph-options";

/**
 * The latest frame of a take being rendered. The GPU sends frames along with
 * its percentage, so asking starts when there is one. The last frame stays
 * until the finished take has its own poster.
 */
export const useMorphTakeFrame = (
  take: MorphTake | undefined,
): string | undefined => {
  const hasFrames =
    take?.status === "processing" &&
    (take.progress != null || Boolean(take.ingesting));
  const frame = useDreamPreviewFrame(take?.dreamUuid, hasFrames);
  return take && take.status !== "failed" ? frame?.src : undefined;
};
