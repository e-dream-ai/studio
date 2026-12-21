// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EDITOR_SESSION_ID,
  LOCK_HEARTBEAT_MS,
} from "@infinidream/shared/api/editor-project/editor-project-lock";
import { useEditorProjectLock } from "@/hooks/useEditorProjectLock";
import { failWith, fakeApi, sent, type FakeApi } from "../helpers/fake-api";
import {
  createFakeSocket,
  createWrapper,
  type FakeSocket,
} from "../helpers/providers";

const bugsnag = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock("@bugsnag/js", () => ({ default: bugsnag }));

const LOCK = "/v2/editor-projects/p1/lock";
const LOCKED_AT = "2026-12-01T10:00:00.000Z";
const locked = () => failWith(423, { data: { lock: { lockedAt: LOCKED_AT } } });

const wait = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("useEditorProjectLock", () => {
  let api: FakeApi;
  let socket: FakeSocket;

  const open = (projectUuid: string | undefined) => {
    const { wrapper } = createWrapper({ socket });
    return renderHook(
      (uuid: string | undefined) => useEditorProjectLock(uuid),
      { wrapper, initialProps: projectUuid },
    );
  };
  const claims = () => sent(api).filter((r) => r === `PUT ${LOCK}`).length;
  const lockChange = (lockedBy: string | null) =>
    act(() =>
      socket.receive("editor_project_lock", {
        uuid: "p1",
        lockedBy,
        lockedAt: lockedBy ? LOCKED_AT : null,
      }),
    );

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    api = fakeApi();
    api.mockReturnValue({ success: true });
    socket = createFakeSocket();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("does nothing without a project", async () => {
    const { result } = open(undefined);
    await wait();

    expect(api).not.toHaveBeenCalled();
    expect(result.current.status).toBe("idle");
  });

  it("claims the project for this tab, and keeps it", async () => {
    const { result } = open("p1");
    expect(result.current.status).toBe("claiming");
    await wait();

    expect(result.current.status).toBe("held");
    expect(api.mock.calls[0]?.[0].data).toEqual({
      sessionId: EDITOR_SESSION_ID,
      force: false,
    });
    await wait(LOCK_HEARTBEAT_MS * 2);
    expect(claims()).toBe(3);
  });

  it("is blocked while another tab has it, and stops claiming", async () => {
    api.mockReturnValue(locked());
    const { result } = open("p1");
    await wait();

    expect(result.current).toMatchObject({
      status: "blocked",
      lockedAt: LOCKED_AT,
      interrupted: false,
    });
    await wait(LOCK_HEARTBEAT_MS * 2);
    expect(claims()).toBe(1);
  });

  it("does not block editing when the lock can't be claimed", async () => {
    api.mockReturnValue(failWith(500));
    const { result } = open("p1");
    await wait();

    expect(result.current.status).toBe("held");
    expect(bugsnag.notify).toHaveBeenCalledTimes(1);
  });

  it("takes it over when asked", async () => {
    api.mockReturnValue(locked());
    const { result } = open("p1");
    await wait();
    api.mockReturnValue({ success: true });

    act(() => result.current.takeOver());
    await wait();

    expect(api.mock.calls.at(-1)?.[0].data).toEqual({
      sessionId: EDITOR_SESSION_ID,
      force: true,
    });
    expect(result.current.status).toBe("held");
  });

  describe("news from the socket", () => {
    it("joins the project's room, also after a reconnect", async () => {
      open("p1");
      await wait();
      socket.receive("connect");

      expect(socket.emit.mock.calls).toEqual([
        ["join_editor_project", { uuid: "p1", sessionId: EDITOR_SESSION_ID }],
        ["join_editor_project", { uuid: "p1", sessionId: EDITOR_SESSION_ID }],
      ]);
    });

    it("says it was interrupted when another tab takes over", async () => {
      const { result } = open("p1");
      await wait();

      await lockChange("other-tab");

      expect(result.current).toMatchObject({
        status: "blocked",
        interrupted: true,
      });
    });

    it("claims a released lock, unless it was taken from this tab", async () => {
      api.mockReturnValueOnce(locked());
      const { result } = open("p1");
      await wait();

      await lockChange(null);
      await wait();
      expect(result.current.status).toBe("held");

      await lockChange("other-tab");
      await lockChange(null);
      await wait();
      expect(claims()).toBe(2);
      expect(result.current.status).toBe("blocked");
    });

    it("does not claim a released lock from a hidden tab", async () => {
      api.mockReturnValueOnce(locked());
      vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
      open("p1");
      await wait();

      await lockChange(null);
      await wait();

      expect(claims()).toBe(1);
    });

    it("is held again when this tab gets the lock", async () => {
      api.mockReturnValueOnce(locked());
      const { result } = open("p1");
      await wait();

      await lockChange(EDITOR_SESSION_ID);

      expect(result.current.status).toBe("held");
      expect(claims()).toBe(1);
    });

    it("ignores other projects", async () => {
      const { result } = open("p1");
      await wait();

      act(() =>
        socket.receive("editor_project_lock", {
          uuid: "p2",
          lockedBy: "other-tab",
        }),
      );

      expect(result.current.status).toBe("held");
    });
  });

  describe("leaving", () => {
    it("releases the lock and the room", async () => {
      const { unmount } = open("p1");
      await wait();

      unmount();
      await wait();

      expect(sent(api).at(-1)).toBe(`DELETE ${LOCK}`);
      expect(socket.emit).toHaveBeenLastCalledWith("leave_editor_project", {
        uuid: "p1",
      });
      await wait(LOCK_HEARTBEAT_MS);
      expect(claims()).toBe(1);
    });

    it("releases the lock with a request that outlives the page", async () => {
      const fetch = vi.fn(async () => new Response("{}"));
      vi.stubGlobal("fetch", fetch);
      open("p1");
      await wait();

      window.dispatchEvent(new Event("pagehide"));
      await wait();

      expect(fetch).toHaveBeenCalledTimes(1);
      const request = fetch.mock.calls[0]?.at(0) as unknown as Request;
      expect(request.method).toBe("DELETE");
      expect(request.url).toContain(`${LOCK}?sessionId=${EDITOR_SESSION_ID}`);
      expect(request.keepalive).toBe(true);
    });
  });
});
