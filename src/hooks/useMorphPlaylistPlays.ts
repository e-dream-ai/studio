import { useQueryClient } from "@tanstack/react-query";
import Bugsnag from "@bugsnag/js";
import { toast } from "react-toastify";
import { useUpdatePlaylist } from "@infinidream/shared/api/playlist/mutation/useUpdatePlaylist";
import { playlistKeys } from "@infinidream/shared/api/playlist/playlist.keys";
import { usePlaylist } from "@infinidream/shared/api/playlist/query/usePlaylist";
import type { ApiResponse } from "@infinidream/shared/types/api.types";
import type { Playlist } from "@infinidream/shared/types/playlist.types";
import { MORPH_PLAYS } from "@/constants/morph-options";
import { useMorphStore } from "@/stores/morph.store";

/**
 * How many times in a row the playlist plays each looping dream: its "loops"
 * field, which can also be edited on the playlist's page. Before the project
 * has a playlist, the number the new one will get. Undefined while loading.
 */
export function useMorphPlaylistPlays() {
  const queryClient = useQueryClient();
  const uuid = useMorphStore((s) => s.savedPlaylistUuid);
  const newPlaylistPlays = useMorphStore((s) => s.newPlaylistPlays);
  const { data } = usePlaylist(uuid ?? undefined, Boolean(uuid));
  const { mutateAsync: updatePlaylist } = useUpdatePlaylist();
  const playlist = data?.data?.playlist;

  const setPlays = async (loops: number) => {
    if (!uuid) {
      useMorphStore.getState().setNewPlaylistPlays(loops);
      return;
    }
    if (!playlist) return;

    const queryKey = playlistKeys.detail(uuid);
    await queryClient.cancelQueries({ queryKey });
    queryClient.setQueryData<ApiResponse<{ playlist?: Playlist }>>(
      queryKey,
      (current) =>
        current?.data?.playlist && {
          ...current,
          data: {
            ...current.data,
            playlist: { ...current.data.playlist, loops },
          },
        },
    );
    try {
      await updatePlaylist({ uuid, values: { name: playlist.name, loops } });
    } catch (error) {
      Bugsnag.notify(error as Error);
      toast.error("Could not update the playlist. Try again.");
      void queryClient.invalidateQueries({ queryKey });
    }
  };

  // Players treat 0, a playlist's default, as playing once.
  const plays = uuid
    ? playlist && Math.max(MORPH_PLAYS.min, playlist.loops ?? 0)
    : newPlaylistPlays;

  return { plays, setPlays };
}
