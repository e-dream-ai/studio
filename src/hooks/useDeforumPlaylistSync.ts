import { useDeforumStore } from "@/stores/deforum.store";
import { deforumPlaylistDreams } from "../utils/deforum-targets";
import {
  usePlaylistDreamSync,
  type PlaylistDreamSyncSource,
} from "./usePlaylistDreamSync";

const readDeforumPlaylist = (): PlaylistDreamSyncSource => {
  const s = useDeforumStore.getState();
  return {
    playlistUuid: s.savedPlaylistUuid,
    desired: deforumPlaylistDreams(s.clips),
    synced: s.syncedPlaylistDreamUuids,
  };
};

const markDeforumSynced = (dreamUuids: string[]) =>
  useDeforumStore.getState().setPlaylistDreamsSynced(dreamUuids);

/**
 * Keep the linked playlist in step with the clips: a new final render goes in,
 * the one it replaced comes out, and the order follows the clip list. Tests
 * never reach the playlist. Items this editor didn't put there are untouched.
 */
export function useDeforumPlaylistSync(enabled: boolean) {
  const playlistUuid = useDeforumStore((s) => s.savedPlaylistUuid);
  const desiredKey = useDeforumStore((s) =>
    deforumPlaylistDreams(s.clips).join(","),
  );

  usePlaylistDreamSync({
    enabled,
    playlistUuid,
    desiredKey,
    read: readDeforumPlaylist,
    onSynced: markDeforumSynced,
    errorToastId: "deforum-playlist-sync-error",
  });
}
