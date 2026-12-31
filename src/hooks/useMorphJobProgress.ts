import { useShallow } from "zustand/react/shallow";
import { everyMorphClip, useMorphStore } from "@/stores/morph.store";
import type { JobUpdate } from "@infinidream/shared/hooks/useJobTracking";
import { useJobTracking } from "@infinidream/shared/hooks/useJobTracking";
import { isPendingStatus } from "@infinidream/shared/utils/job-progress.util";

const RECONCILE = { intervalMs: 30_000 };

const getTakeStatus = (dreamUuid: string) =>
  everyMorphClip(useMorphStore.getState())
    .flatMap((clip) => clip.takes)
    .find((take) => take.dreamUuid === dreamUuid)?.status;

const applyTakeUpdate = (
  uuid: string,
  { status, progress, stage }: JobUpdate,
) => {
  if (!status) return;
  useMorphStore
    .getState()
    .updateTakeStatus(uuid, status, progress, stage === "ingesting");
};

export function useMorphJobProgress() {
  const pendingUuids = useMorphStore(
    useShallow((s) =>
      everyMorphClip(s).flatMap((clip) =>
        clip.takes.flatMap((take) =>
          isPendingStatus(take.status) ? [take.dreamUuid] : [],
        ),
      ),
    ),
  );

  useJobTracking({
    pendingUuids,
    getStatus: getTakeStatus,
    onUpdate: applyTakeUpdate,
    reconcile: RECONCILE,
    toastFailures: true,
  });
}
