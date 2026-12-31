// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MorphPlaysField } from "@/components/morph-plays-field";
import { selectMorphProject, useMorphStore } from "@/stores/morph.store";
import { SAVE_ADAPTERS } from "@/utils/save-adapters";
import { bodiesOf, failWith, fakeApi, type FakeApi } from "../helpers/fake-api";
import { createWrapper } from "../helpers/providers";

vi.mock("@bugsnag/js", () => ({ default: { notify: vi.fn() } }));
const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock("react-toastify", () => ({ toast }));

const store = () => useMorphStore.getState();

let api: FakeApi;
let playlist: { uuid: string; name: string; loops: number };
let failUpdate: boolean;

const show = () => {
  const { getByRole } = render(<MorphPlaysField />, createWrapper());
  const input = getByRole("textbox", {
    name: "Times to play looping dreams",
  }) as HTMLInputElement;
  const enter = (value: string) => {
    fireEvent.change(input, { target: { value } });
    fireEvent.blur(input);
  };
  return { input, enter };
};

beforeEach(() => {
  vi.clearAllMocks();
  store().resetMorph();
  playlist = { uuid: "pl", name: "Mine", loops: 0 };
  failUpdate = false;
  api = fakeApi();
  api.mockImplementation(({ method, data }) => {
    if (method === "PUT") {
      if (failUpdate) return failWith(500);
      playlist = { ...playlist, ...(data as object) };
    }
    return { success: true, data: { playlist } };
  });
});

afterEach(cleanup);

describe("before the project has a playlist", () => {
  it("starts at 3, and a new playlist gets what is set", () => {
    const { input, enter } = show();
    expect(input.value).toBe("3");
    enter("5");
    expect(input.value).toBe("5");
    expect(SAVE_ADAPTERS.morph.playlistSettings?.()).toEqual({ loops: 5 });
    expect(api).not.toHaveBeenCalled();
  });

  it("is saved with the project, and 3 for one saved without it", () => {
    store().setNewPlaylistPlays(7);
    const saved = selectMorphProject(store());
    store().resetMorph();
    store().restoreMorph(saved);
    expect(store().newPlaylistPlays).toBe(7);
    store().restoreMorph({ clips: [] });
    expect(store().newPlaylistPlays).toBe(3);
  });

  it("keeps to whole numbers from 1", () => {
    const { input, enter } = show();
    enter("0");
    expect(input.value).toBe("1");
    enter("2.5");
    expect(input.value).toBe("1");
    enter("");
    expect(input.value).toBe("1");
  });
});

describe("with a playlist", () => {
  beforeEach(() => store().linkSavedPlaylist("pl", []));

  it("shows the playlist's number and never changes it by itself", async () => {
    const { input } = show();
    expect(input.disabled).toBe(true);
    await waitFor(() => expect(input.value).toBe("1"));
    expect(bodiesOf(api, "PUT", "/v1/playlist/pl")).toEqual([]);
  });

  it("updates the playlist", async () => {
    playlist.loops = 3;
    const { input, enter } = show();
    await waitFor(() => expect(input.value).toBe("3"));
    enter("4");
    await waitFor(() =>
      expect(bodiesOf(api, "PUT", "/v1/playlist/pl")).toEqual([
        { name: "Mine", loops: 4 },
      ]),
    );
    expect(input.value).toBe("4");
  });

  it("goes back to the playlist's number when the update fails", async () => {
    playlist.loops = 3;
    failUpdate = true;
    const { input, enter } = show();
    await waitFor(() => expect(input.value).toBe("3"));
    enter("4");
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    await waitFor(() => expect(input.value).toBe("3"));
    await act(async () => {});
  });
});
