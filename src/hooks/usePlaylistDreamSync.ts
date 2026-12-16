import { useCallback, useEffect, useRef } from "react";
import axios from "axios";
import Bugsnag from "@bugsnag/js";
import { toast } from "react-toastify";
import { useAddPlaylistItem } from "@infinidream/shared/api/playlist/mutation/useAddPlaylistItem";
import { useDeletePlaylistItem } from "@infinidream/shared/api/playlist/mutation/useDeletePlaylistItem";
import { useOrderPlaylist } from "@infinidream/shared/api/playlist/mutation/useOrderPlaylist";
import { fetchAllPlaylistItems } from "@infinidream/shared/api/playlist/query/usePlaylistItems";
import {
  planPlaylistChanges,
  planPlaylistOrder,
} from "../utils/action-playlist-sync";
import { wait } from "@infinidream/shared/utils/function.util";

const SYNC_DELAY_MS = 500;
const RETRY_DELAY_MS = 5000;
const MAX_RETRIES = 3;

const statusOf = (err: unknown): number | undefined =>
  axios.isAxiosError(err) ? err.response?.status : undefined;

const isRetryable = (err: unknown): boolean => {
  if (!axios.isAxiosError(err)) return true;
  const status = err.response?.status;
  return status === undefined || status >= 500;
};

export interface PlaylistDreamSyncSource {
  playlistUuid: string | null;
  desired: string[];
  synced: string[];
}

interface PlaylistDreamSyncOptions {
  enabled: boolean;
  playlistUuid: string | null;
  desiredKey: string;
  read: () => PlaylistDreamSyncSource;
  onSynced: (dreamUuids: string[]) => void;
  errorToastId: string;
}

export function usePlaylistDreamSync({
  enabled,
  playlistUuid,
  desiredKey,
  read,
  onSynced,
  errorToastId,
}: PlaylistDreamSyncOptions) {
  const { mutateAsync: addItem } = useAddPlaylistItem();
  const { mutateAsync: deleteItem } = useDeletePlaylistItem();
  const { mutateAsync: orderPlaylist } = useOrderPlaylist();

  const enabledRef = useRef(enabled);
  const isSyncingRef = useRef(false);
  const rerunRef = useRef(false);

  useEffect(() => {
    enabledRef.current = enabled;
    return () => {
      enabledRef.current = false;
    };
  }, [enabled]);

  const syncOnce = useCallback(async () => {
    const { playlistUuid: playlistUUID, desired, synced } = read();
    if (!enabledRef.current || !playlistUUID) return;
    if (desired.join(",") === synced.join(",")) return;

    let items = await fetchAllPlaylistItems(playlistUUID);
    const { add, remove } = planPlaylistChanges(
      items,
      desired,
      new Set(synced),
    );

    for (const uuid of add) {
      try {
        await addItem({ playlistUUID, values: { type: "dream", uuid } });
      } catch (err) {
        const status = statusOf(err);
        if (status !== 404 && status !== 409) throw err;
        if (status === 404) Bugsnag.notify(err as Error);
      }
    }

    for (const item of remove) {
      try {
        await deleteItem({ playlistUUID, itemId: item.id });
      } catch (err) {
        if (statusOf(err) !== 404) throw err;
      }
    }

    if (add.length > 0 || remove.length > 0) {
      items = await fetchAllPlaylistItems(playlistUUID);
    }
    const order = planPlaylistOrder(items, desired);
    if (order) {
      await orderPlaylist({
        uuid: playlistUUID,
        values: { order },
        mode: "server-driven",
      });
    }
    onSynced(desired);
  }, [addItem, deleteItem, orderPlaylist, read, onSynced]);

  const runSync = useCallback(async () => {
    if (isSyncingRef.current) {
      rerunRef.current = true;
      return;
    }
    isSyncingRef.current = true;
    let failures = 0;

    try {
      do {
        rerunRef.current = false;
        try {
          await syncOnce();
          failures = 0;
        } catch (err) {
          Bugsnag.notify(err as Error);
          failures += 1;
          if (!isRetryable(err) || failures > MAX_RETRIES) {
            toast.error("Could not update the playlist.", {
              toastId: errorToastId,
            });
            break;
          }
          await wait(RETRY_DELAY_MS * failures);
          rerunRef.current = true;
        }
      } while (rerunRef.current && enabledRef.current);
    } finally {
      isSyncingRef.current = false;
    }
  }, [syncOnce, errorToastId]);

  useEffect(() => {
    if (!enabled || !playlistUuid) return;
    const timer = setTimeout(() => void runSync(), SYNC_DELAY_MS);
    return () => clearTimeout(timer);
  }, [enabled, playlistUuid, desiredKey, runSync]);
}
