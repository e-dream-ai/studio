import { useMorphStore } from "@/stores/morph.store";
import { morphPlaylistDreams } from "../utils/morph-params";
import {
  usePlaylistDreamSync,
  type PlaylistDreamSyncSource,
} from "./usePlaylistDreamSync";

const readMorphPlaylist = (): PlaylistDreamSyncSource => {
  const s = useMorphStore.getState();
  return {
    playlistUuid: s.savedPlaylistUuid,
    desired: morphPlaylistDreams(s.takes),
    synced: s.syncedPlaylistDreamUuids,
  };
};

const markMorphSynced = (dreamUuids: string[]) =>
  useMorphStore.getState().setPlaylistDreamsSynced(dreamUuids);

export function useMorphPlaylistSync(enabled: boolean) {
  const playlistUuid = useMorphStore((s) => s.savedPlaylistUuid);
  const desiredKey = useMorphStore((s) =>
    morphPlaylistDreams(s.takes).join(","),
  );

  usePlaylistDreamSync({
    enabled,
    playlistUuid,
    desiredKey,
    read: readMorphPlaylist,
    onSynced: markMorphSynced,
    errorToastId: "morph-playlist-sync-error",
  });
}
