// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EditorProjectPlaylistRef } from "@infinidream/shared/types/editor-project.types";
import { useEditorProjectPlaylist } from "@/hooks/useEditorProjectPlaylist";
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
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock("react-toastify", () => ({ toast }));

const adapter = vi.hoisted(() => ({
  pendingDreamUuids: vi.fn<() => string[]>(),
  link: vi.fn(),
  defaultName: vi.fn(async () => "Deforum 2026-12-20"),
}));
vi.mock("@/utils/save-adapters", () => ({
  SAVE_ADAPTERS: { deforum: adapter },
}));

describe("useEditorProjectPlaylist", () => {
  let api: FakeApi;
  let attachPlaylist: ReturnType<
    typeof vi.fn<(next: EditorProjectPlaylistRef) => Promise<boolean>>
  >;

  const setup = (
    playlist: EditorProjectPlaylistRef | null = null,
    fallbackName = "",
  ) => {
    const { wrapper } = createWrapper();
    return renderHook(
      () =>
        useEditorProjectPlaylist({
          mode: "deforum",
          playlist,
          attachPlaylist,
          fallbackName,
        }),
      { wrapper },
    ).result;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    attachPlaylist = vi.fn(async () => true);
    adapter.pendingDreamUuids.mockReturnValue(["d1", "d2", "d3"]);
    api = fakeApi();
    api.mockImplementation(({ method, url, data }) => {
      if (method === "POST" && url === "/v1/playlist") {
        const name = (data as { name: string }).name;
        return { success: true, data: { playlist: { uuid: "pl-new", name } } };
      }
      if (url.endsWith("/playback-items"))
        return { data: { items: [{ id: 1, dreamItem: { uuid: "d2" } }] } };
      if (url.endsWith("/items")) {
        const { items } = data as { items: unknown[] };
        return { success: true, data: { added: items.length } };
      }
      return { success: true };
    });
  });

  afterEach(cleanup);

  describe("saving without a playlist", () => {
    it("creates one with the typed name and adds the dreams it lacks", async () => {
      const result = setup();
      act(() => result.current.setName("  Night drive  "));
      expect(result.current.name).toBe("  Night drive  ");

      await act(() => result.current.save());

      expect(bodiesOf(api, "POST", "/v1/playlist")).toEqual([
        { name: "Night drive" },
      ]);
      expect(attachPlaylist).toHaveBeenCalledWith({
        uuid: "pl-new",
        name: "Night drive",
      });
      expect(adapter.link).toHaveBeenCalledWith("pl-new");
      expect(bodiesOf(api, "POST", "/v1/playlist/pl-new/items")).toEqual([
        {
          items: [
            { type: "dream", uuid: "d1" },
            { type: "dream", uuid: "d3" },
          ],
        },
      ]);
      expect(toast.success).toHaveBeenCalledWith("Saved to Night drive");
      expect(result.current).toMatchObject({ status: "idle", name: "" });
    });

    it.each([
      ["the project's name", "Project name", "Project name"],
      ["a name from the editor", "", "Deforum 2026-12-20"],
    ])("falls back to %s", async (_case, fallback, expected) => {
      const result = setup(null, fallback);
      await act(() => result.current.save());

      expect(bodiesOf(api, "POST", "/v1/playlist")).toEqual([
        { name: expected },
      ]);
    });

    it("does not link a playlist the project could not take", async () => {
      attachPlaylist.mockResolvedValue(false);
      const result = setup();
      act(() => result.current.setName("Mine"));
      await act(() => result.current.save());

      expect(adapter.link).not.toHaveBeenCalled();
      expect(toast.error).toHaveBeenCalledWith(
        'Could not save "Mine". Try again.',
      );
      expect(result.current.name).toBe("Mine");
    });

    it("says the playlist exists when only adding the dreams failed", async () => {
      const answer = api.getMockImplementation()!;
      api.mockImplementation((request) =>
        request.url.endsWith("/items") ? failWith(500) : answer(request),
      );
      const result = setup(null, "Mine");
      await act(() => result.current.save());

      expect(adapter.link).toHaveBeenCalled();
      expect(toast.error).toHaveBeenCalledWith(
        "Mine was created, but adding the dreams failed.",
      );
    });
  });

  describe("with a playlist", () => {
    const playlist = { uuid: "pl-1", name: "Saved" };

    it("adds the dreams it lacks", async () => {
      const result = setup(playlist);
      expect(result.current.name).toBe("Saved");

      await act(() => result.current.save());

      expect(sent(api)).toEqual([
        "GET /v1/playlist/pl-1/playback-items",
        "POST /v1/playlist/pl-1/items",
      ]);
      expect(bodiesOf(api, "POST", "/v1/playlist")).toEqual([]);
      expect(toast.success).toHaveBeenCalledWith("Saved to Saved");
    });

    it("sends nothing when there is nothing to add", async () => {
      adapter.pendingDreamUuids.mockReturnValue([]);
      const result = setup(playlist);
      await act(() => result.current.save());

      expect(api).not.toHaveBeenCalled();
    });

    it("renames the playlist, and the project at once", async () => {
      const result = setup(playlist);
      await act(async () => result.current.setName(" Renamed "));

      expect(attachPlaylist).toHaveBeenCalledExactlyOnceWith({
        uuid: "pl-1",
        name: "Renamed",
      });
      expect(bodiesOf(api, "PUT", "/v1/playlist/pl-1")).toEqual([
        { name: "Renamed" },
      ]);
    });

    it("puts the old name back when the rename fails", async () => {
      api.mockReturnValue(failWith(500));
      const result = setup(playlist);
      await act(async () => result.current.setName("Renamed"));

      expect(attachPlaylist).toHaveBeenLastCalledWith(playlist);
      expect(toast.error).toHaveBeenCalledWith(
        'Could not rename to "Renamed". Try again.',
      );
    });

    it("does not rename to the same or an empty name", async () => {
      const result = setup(playlist);
      await act(async () => result.current.setName(" Saved "));
      await act(async () => result.current.setName("  "));

      expect(api).not.toHaveBeenCalled();
    });
  });
});
