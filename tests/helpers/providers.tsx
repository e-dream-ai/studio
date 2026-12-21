import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentProps, ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import { AuthContext } from "@infinidream/shared/context/auth.context";
import { SocketContext } from "@infinidream/shared/context/socket.context";

type Listener = (...args: unknown[]) => void;

/** A socket that goes nowhere; `receive` plays an event from the server. */
export const createFakeSocket = () => {
  const listeners = new Map<string, Set<Listener>>();
  return {
    connected: true,
    emit: vi.fn(),
    on(event: string, listener: Listener) {
      listeners.set(
        event,
        (listeners.get(event) ?? new Set<Listener>()).add(listener),
      );
    },
    off(event: string, listener: Listener) {
      listeners.get(event)?.delete(listener);
    },
    receive(event: string, ...args: unknown[]) {
      listeners.get(event)?.forEach((listener) => listener(...args));
    },
  };
};

export type FakeSocket = ReturnType<typeof createFakeSocket>;

type AuthValue = ComponentProps<typeof AuthContext.Provider>["value"];
type SocketValue = ComponentProps<typeof SocketContext.Provider>["value"];

/**
 * What the studio's hooks need around them: a signed-in user, a query
 * client, a router and, if given, a socket.
 */
export const createWrapper = ({
  socket,
  path = "/",
}: { socket?: FakeSocket; path?: string } = {}) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const auth = { user: { uuid: "user-1" } } as unknown as AuthValue;
  const socketValue = {
    socket: socket as unknown as SocketValue["socket"],
    isConnected: Boolean(socket),
  } as SocketValue;

  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={auth}>
        <SocketContext.Provider value={socketValue}>
          <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>
        </SocketContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );

  return { wrapper, queryClient };
};
