// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  StudioAction,
  StudioImage,
  StudioJob,
} from "@infinidream/shared/types/studio.types";
import { useActionPlaylistSync } from "@/hooks/useActionPlaylistSync";
import {
  type PlaylistDreamSyncSource,
  usePlaylistDreamSync,
} from "@/hooks/usePlaylistDreamSync";
import { useStudioStore } from "@/stores/studio.store";
import {
  bodiesOf,
  failWith,
  fakeApi,
  sent,
  type FakeApi,
} from "../helpers/fake-api";
import { createWrapper } from "../helpers/providers";

const bugsnag = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock("@bugsnag/js", () => ({ default: bugsnag }));
const toast = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("react-toastify", () => ({ toast }));

const PLAYLIST = "/v1/playlist/pl";
const ITEMS = `${PLAYLIST}/playback-items`;

type Item = { id: number; order: number; dreamItem: { uuid: string } };

/** A playlist on a fake backend that adds, removes and orders items. */
const playlistBackend = (api: FakeApi, uuids: string[]) => {
  let nextId = 100;
  let items: Item[] = uuids.map((uuid, i) => ({
    id: i + 1,
    order: i,
    dreamItem: { uuid },
  }));
  const add = (uuid: string) =>
    items.push({ id: nextId++, order: items.length, dreamItem: { uuid } });

  api.mockImplementation(({ method, url, data }) => {
    if (method === "GET" && url === ITEMS)
      return { data: { items: structuredClone(items) } };
    if (method === "PUT" && url === `${PLAYLIST}/add-item`) {
      add((data as { uuid: string }).uuid);
      return { success: true };
    }
    if (method === "POST" && url === `${PLAYLIST}/items`) {
      const added = (data as { items: { uuid: string }[] }).items;
      added.forEach(({ uuid }) => add(uuid));
      return { success: true, data: { added: added.length } };
    }
    if (method === "DELETE") {
      const id = Number(url.split("/").pop());
      items = items.filter((item) => item.id !== id);
      return { success: true };
    }
    if (method === "PUT" && url === `${PLAYLIST}/order`) {
      for (const { id, order } of (data as { order: Item[] }).order) {
        const item = items.find((candidate) => candidate.id === id);
        if (item) item.order = order;
      }
      return { success: true };
    }
    return failWith(404);
  });

  return () =>
    [...items]
      .sort((a, b) => a.order - b.order)
      .map(({ dreamItem }) => dreamItem.uuid);
};

const wait = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

let api: FakeApi;

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  api = fakeApi();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("usePlaylistDreamSync", () => {
  let source: PlaylistDreamSyncSource;

  const sync = (enabled = true) => {
    const onSynced = vi.fn((uuids: string[]) => {
      source.synced = uuids;
    });
    const { wrapper } = createWrapper();
    const view = renderHook(
      (props: { enabled: boolean; key: string }) =>
        usePlaylistDreamSync({
          enabled: props.enabled,
          playlistUuid: source.playlistUuid,
          desiredKey: props.key,
          read: () => source,
          onSynced,
          errorToastId: "sync-error",
        }),
      { wrapper, initialProps: { enabled, key: source.desired.join() } },
    );
    return { ...view, onSynced };
  };

  beforeEach(() => {
    source = { playlistUuid: "pl", desired: ["a", "b"], synced: [] };
  });

  it("adds what is missing, removes what it put there before, and orders", async () => {
    const playlist = playlistBackend(api, ["b", "mine", "old"]);
    source.synced = ["b", "old"];
    const { onSynced } = sync();

    await wait(499);
    expect(api).not.toHaveBeenCalled();
    await wait(1);

    expect(playlist()).toEqual(["a", "mine", "b"]);
    expect(onSynced).toHaveBeenCalledExactlyOnceWith(["a", "b"]);
  });

  it("does nothing when the playlist already matches", async () => {
    playlistBackend(api, ["a", "b"]);
    source.synced = ["a", "b"];
    sync();
    await wait(500);

    expect(api).not.toHaveBeenCalled();
  });

  it("does nothing while disabled", async () => {
    playlistBackend(api, []);
    sync(false);
    await wait(10_000);

    expect(api).not.toHaveBeenCalled();
  });

  it("skips a dream that is already there or gone", async () => {
    const answer = (() => {
      playlistBackend(api, []);
      return api.getMockImplementation()!;
    })();
    api.mockImplementation((request) =>
      request.url.endsWith("/add-item")
        ? failWith((request.data as { uuid: string }).uuid === "a" ? 409 : 404)
        : answer(request),
    );
    const { onSynced } = sync();
    await wait(500);

    expect(onSynced).toHaveBeenCalledTimes(1);
    expect(bugsnag.notify).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("tries again later after a server error, then gives up and says so", async () => {
    api.mockReturnValue(failWith(503));
    const { onSynced } = sync();
    await wait(500);
    expect(api).toHaveBeenCalledTimes(1);

    await wait(5_000);
    expect(api).toHaveBeenCalledTimes(2);
    await wait(10_000 + 15_000);
    expect(api).toHaveBeenCalledTimes(4);
    expect(toast.error).toHaveBeenCalledWith("Could not update the playlist.", {
      toastId: "sync-error",
    });
    expect(onSynced).not.toHaveBeenCalled();
  });

  it("gives up at once when the request itself is wrong", async () => {
    api.mockReturnValue(failWith(403));
    sync();
    await wait(500);
    await wait(60_000);

    expect(api).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it("runs again for a change that came during a sync", async () => {
    const playlist = playlistBackend(api, []);
    const answer = api.getMockImplementation()!;
    let release: () => void = () => undefined;
    api.mockImplementationOnce(
      (request) =>
        new Promise((resolve) => {
          release = () => resolve(answer(request));
        }),
    );
    const { rerender } = sync();
    await wait(500);

    source.desired = ["a", "b", "c"];
    rerender({ enabled: true, key: "a,b,c" });
    await wait(500);
    await act(async () => release());
    await wait();

    expect(playlist()).toEqual(["a", "b", "c"]);
  });
});

describe("useActionPlaylistSync", () => {
  const image = (uuid: string): StudioImage => ({
    uuid,
    url: "",
    name: uuid,
    status: "processed",
  });
  const action = (id: string): StudioAction => ({ id, prompt: id });
  const job = (
    imageId: string,
    actionId: string,
    status: StudioJob["status"] = "processed",
  ): StudioJob => ({
    imageId,
    actionId,
    dreamUuid: `${imageId}${actionId}`,
    jobType: "ltx-i2v",
    status,
  });

  const sync = () => {
    const { wrapper } = createWrapper();
    return renderHook(() => useActionPlaylistSync(true), { wrapper });
  };

  beforeEach(() => {
    useStudioStore.getState().resetSession();
    useStudioStore.setState({
      outputPlaylistId: "pl",
      images: [image("i1"), image("i2")],
      actions: [action("A"), action("B")],
      jobs: [
        job("i2", "A"),
        job("i1", "B"),
        job("i1", "A"),
        job("i2", "B", "processing"),
      ],
      historyJobs: [job("old", "A")],
    });
  });

  it("puts the finished clips in matrix order, and keeps other items", async () => {
    const playlist = playlistBackend(api, ["i2A", "oldA", "other", "i1A"]);
    sync();
    await wait(500);

    expect(playlist()).toEqual(["i1A", "other", "i1B", "i2A"]);
    expect(bodiesOf(api, "POST", `${PLAYLIST}/items`)).toEqual([
      {
        items: [{ type: "dream", uuid: "i1B" }],
      },
    ]);
  });

  it("adds one at a time when a batch is refused for one dream", async () => {
    const playlist = playlistBackend(api, []);
    const answer = api.getMockImplementation()!;
    api.mockImplementation((request) =>
      request.url.endsWith("/items") ? failWith(409) : answer(request),
    );
    sync();
    await wait(500);

    expect(playlist()).toEqual(["i1A", "i1B", "i2A"]);
    expect(sent(api).filter((r) => r.endsWith("/add-item"))).toHaveLength(3);
  });

  it("follows a clip that finishes", async () => {
    const playlist = playlistBackend(api, []);
    sync();
    await wait(500);

    act(() =>
      useStudioStore.getState().updateJob("i2B", { status: "processed" }),
    );
    await wait(500);

    expect(playlist()).toEqual(["i1A", "i1B", "i2A", "i2B"]);
  });
});
