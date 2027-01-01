import type { QueryClient } from "@tanstack/react-query";
import { playlistQueryOptions } from "@infinidream/shared/api/playlist/query/usePlaylist";
import type { Playlist } from "@infinidream/shared/types/playlist.types";

type PlaybackFields = Pick<Playlist, "loops" | "transitionTime">;

/** How players play a playlist. An enhance playlist copies these from its source. */
export type PlaybackSettings = {
  loops: number;
  transitionTime: number | null;
};

/** Unset values get the backend's defaults, so a copy also clears old values. */
export const getPlaybackSettings = ({
  loops,
  transitionTime,
}: PlaybackFields): PlaybackSettings => ({
  loops: loops ?? 0,
  transitionTime: transitionTime ?? null,
});

/** False while either playlist is still loading. */
export const playbackSettingsDiffer = (
  a: PlaybackFields | undefined,
  b: PlaybackFields | undefined,
): boolean => {
  if (!a || !b) return false;
  const left = getPlaybackSettings(a);
  const right = getPlaybackSettings(b);
  return (
    left.loops !== right.loops || left.transitionTime !== right.transitionTime
  );
};

/** Always asks the server: the source may have been edited in another tab. */
export const fetchPlaybackSettings = async (
  queryClient: QueryClient,
  playlistUuid: string,
): Promise<PlaybackSettings> => {
  const response = await queryClient.fetchQuery({
    ...playlistQueryOptions(playlistUuid),
    staleTime: 0,
  });
  const playlist = response.data?.playlist;
  if (!playlist) throw new Error("No playlist in response");
  return getPlaybackSettings(playlist);
};
