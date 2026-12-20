// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EDITOR_SESSION_ID } from "@infinidream/shared/api/editor-project/editor-project-lock";
import type { EditorProject } from "@infinidream/shared/types/editor-project.types";
import {
  SAVE_DEBOUNCE_MS,
  useEditorProjectSync,
} from "@/hooks/useEditorProjectSync";
import { useStudioStore } from "@/stores/studio.store";
import { EDITOR_STATE_SCHEMA_VERSION } from "@/utils/editor-project-state";
import { bodiesOf, failWith, fakeApi, type FakeApi } from "../helpers/fake-api";
import { createWrapper } from "../helpers/providers";

const bugsnag = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock("@bugsnag/js", () => ({ default: bugsnag }));

const PROJECTS = "/v2/editor-projects";

const projectOf = (overrides: Partial<EditorProject> = {}): EditorProject =>
  ({
    uuid: "p1",
    editorId: "action",
    name: "My project",
    revision: 3,
    state: { actions: [{ id: "saved", prompt: "from the server" }] },
    playlist: null,
    ...overrides,
  }) as EditorProject;

const reply = (project: EditorProject) => ({
  success: true,
  data: { project },
});

/** Answers like the backend: each update bumps the revision. */
const backend = (api: FakeApi, project = projectOf()) => {
  let revision = project.revision;
  api.mockImplementation(({ method, url, data }) => {
    const body = data as { revision?: number; name?: string };
    if (method === "GET") return reply({ ...project, revision });
    if (method === "POST")
      return reply(projectOf({ uuid: "new-1", name: body.name, revision: 1 }));
    revision = (body.revision ?? revision) + 1;
    return reply({ ...project, uuid: url.split("/").pop()!, revision });
  });
};

const open = (projectUuid?: string, canSave = true) => {
  const { wrapper } = createWrapper({
    path: projectUuid ? `/action/${projectUuid}` : "/action",
  });
  return renderHook(
    (props: { projectUuid?: string; canSave: boolean }) => ({
      sync: useEditorProjectSync("action", props.projectUuid, props.canSave),
      path: useLocation().pathname,
    }),
    { wrapper, initialProps: { projectUuid, canSave } },
  );
};

const edit = (prompt = "an edit") =>
  act(() =>
    useStudioStore.getState().addAction({ id: crypto.randomUUID(), prompt }),
  );
const wait = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));
const settle = () => wait(SAVE_DEBOUNCE_MS);
const prompts = () => useStudioStore.getState().actions.map((a) => a.prompt);
const updates = (api: FakeApi, uuid = "p1") =>
  bodiesOf(api, "PUT", `${PROJECTS}/${uuid}`) as Array<{ revision: number }>;

describe("useEditorProjectSync", () => {
  let api: FakeApi;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    useStudioStore.getState().resetSession();
    api = fakeApi();
    backend(api);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  describe("a new project", () => {
    it("is not created while it is empty", async () => {
      const { result } = open();
      await settle();

      expect(api).not.toHaveBeenCalled();
      expect(result.current.sync).toMatchObject({
        status: "idle",
        canWrite: true,
      });
    });

    it("is not created when the edits leave it empty", async () => {
      open();
      await edit();
      act(() => useStudioStore.setState({ actions: [] }));
      await settle();

      expect(api).not.toHaveBeenCalled();
    });

    it("is created after the first edit, and the URL follows it", async () => {
      const { result } = open();
      await edit("first");
      await wait(SAVE_DEBOUNCE_MS - 1);
      expect(api).not.toHaveBeenCalled();

      await wait(1);

      expect(bodiesOf(api, "POST", PROJECTS)).toEqual([
        expect.objectContaining({
          editorId: "action",
          name: "Untitled",
          schemaVersion: EDITOR_STATE_SCHEMA_VERSION,
          state: expect.objectContaining({
            actions: [expect.objectContaining({ prompt: "first" })],
          }),
        }),
      ]);
      expect(result.current.path).toBe("/action/new-1");
      expect(result.current.sync).toMatchObject({
        status: "saved",
        name: "Untitled",
      });
    });
  });

  describe("an existing project", () => {
    it("loads into the editor without saving it back", async () => {
      useStudioStore.getState().addAction({ id: "old", prompt: "left over" });
      const { result } = open("p1");
      expect(result.current.sync).toMatchObject({
        status: "loading",
        canWrite: false,
      });
      expect(prompts()).toEqual([]);

      await wait();
      await settle();

      expect(prompts()).toEqual(["from the server"]);
      expect(result.current.sync).toMatchObject({
        status: "saved",
        name: "My project",
        canWrite: true,
      });
      expect(updates(api)).toEqual([]);
    });

    it("saves edits once they stop, on the revision it has", async () => {
      open("p1");
      await wait();

      await edit("one");
      await wait(SAVE_DEBOUNCE_MS * 0.75);
      await edit("two");
      await wait(SAVE_DEBOUNCE_MS * 0.5);
      expect(updates(api)).toEqual([]);
      await settle();
      await edit("three");
      await settle();

      expect(updates(api).map(({ revision }) => revision)).toEqual([3, 4]);
      expect(updates(api)[0]).toMatchObject({
        schemaVersion: EDITOR_STATE_SCHEMA_VERSION,
        state: expect.objectContaining({
          actions: expect.arrayContaining([
            expect.objectContaining({ prompt: "two" }),
          ]),
        }),
      });
    });

    it("does not save what is already saved", async () => {
      open("p1");
      await wait();
      await edit();
      await settle();

      act(() =>
        useStudioStore.setState({
          actions: [...prompts().keys()].map(
            (i) => useStudioStore.getState().actions[i]!,
          ),
        }),
      );
      await settle();

      expect(updates(api)).toHaveLength(1);
    });

    it("saves an edit at once when the editor closes", async () => {
      const { unmount } = open("p1");
      await wait();
      await edit();

      unmount();
      await wait();

      expect(updates(api)).toHaveLength(1);
    });

    it("does not save while it may not", async () => {
      const { result } = open("p1", false);
      await wait();
      await edit();
      await settle();

      expect(updates(api)).toEqual([]);
      expect(result.current.sync.canWrite).toBe(false);
    });

    it("waits quietly while another tab has the lock", async () => {
      const { result } = open("p1");
      await wait();
      api.mockReturnValue(failWith(423, { data: { lock: {} } }));
      await edit();
      await settle();

      expect(result.current.sync).toMatchObject({
        status: "idle",
        conflict: null,
      });
      expect(bugsnag.notify).not.toHaveBeenCalled();
    });

    it("reports other failures", async () => {
      const { result } = open("p1");
      await wait();
      api.mockReturnValue(failWith(500));
      await edit();
      await settle();

      expect(result.current.sync.status).toBe("error");
      expect(bugsnag.notify).toHaveBeenCalledTimes(1);
    });
  });

  describe("when the project changed elsewhere", () => {
    const theirs = projectOf({
      name: "Theirs",
      revision: 9,
      state: { actions: [{ id: "theirs", prompt: "their edit" }] },
    });

    const conflicted = async () => {
      const view = open("p1");
      await wait();
      api.mockReturnValueOnce(
        failWith(409, { message: "Changed", data: { project: theirs } }),
      );
      await edit("mine");
      await settle();
      return view;
    };

    it("stops saving and asks what to keep", async () => {
      const { result } = await conflicted();

      expect(result.current.sync).toMatchObject({
        status: "error",
        conflict: { revision: 9 },
        canWrite: false,
      });
      await edit("more");
      await settle();
      expect(updates(api)).toHaveLength(1);
    });

    it("can take their version", async () => {
      const { result } = await conflicted();

      act(() => result.current.sync.takeServerVersion());

      expect(prompts()).toEqual(["their edit"]);
      expect(result.current.sync).toMatchObject({
        conflict: null,
        name: "Theirs",
        status: "saved",
      });
      await edit();
      await settle();
      expect(updates(api).at(-1)?.revision).toBe(9);
    });

    it("can overwrite theirs with mine", async () => {
      const { result } = await conflicted();

      await act(() => result.current.sync.overwriteServerVersion());

      expect(updates(api).at(-1)).toMatchObject({
        revision: 9,
        state: expect.objectContaining({
          actions: expect.arrayContaining([
            expect.objectContaining({ prompt: "mine" }),
          ]),
        }),
      });
      expect(prompts()).toContain("mine");
      expect(result.current.sync).toMatchObject({
        conflict: null,
        status: "saved",
      });
    });

    it("can keep mine as a copy", async () => {
      const { result } = await conflicted();

      await act(() => result.current.sync.keepMineAsNewProject());

      expect(bodiesOf(api, "POST", PROJECTS)).toEqual([
        expect.objectContaining({ name: "My project (copy)" }),
      ]);
      expect(result.current.path).toBe("/action/new-1");
      expect(result.current.sync.conflict).toBeNull();
    });
  });

  describe("attachPlaylist", () => {
    it("links the playlist and takes its name", async () => {
      const { result } = open("p1");
      await wait();

      let linked = false;
      await act(async () => {
        linked = await result.current.sync.attachPlaylist({
          uuid: "pl-1",
          name: "My playlist",
        });
      });

      expect(linked).toBe(true);
      expect(updates(api)).toEqual([
        {
          revision: 3,
          playlistUuid: "pl-1",
          name: "My playlist",
          sessionId: EDITOR_SESSION_ID,
        },
      ]);
      expect(result.current.sync).toMatchObject({
        playlist: { uuid: "pl-1" },
        name: "My playlist",
      });
    });

    it("creates the project first if there is none", async () => {
      const { result } = open();
      await act(async () => {
        await result.current.sync.attachPlaylist({ uuid: "pl-1", name: "P" });
      });

      expect(bodiesOf(api, "POST", PROJECTS)).toHaveLength(1);
      expect(updates(api, "new-1")).toEqual([
        {
          revision: 1,
          playlistUuid: "pl-1",
          name: "P",
          sessionId: EDITOR_SESSION_ID,
        },
      ]);
    });

    it("says so when it could not link it", async () => {
      const { result } = open("p1");
      await wait();
      api.mockReturnValue(failWith(500));

      let linked = true;
      await act(async () => {
        linked = await result.current.sync.attachPlaylist({
          uuid: "pl-1",
          name: "P",
        });
      });

      expect(linked).toBe(false);
      expect(bugsnag.notify).toHaveBeenCalledTimes(1);
    });
  });
});
