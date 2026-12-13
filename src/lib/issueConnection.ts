import type { IssueSocketMessage, PublicIssue } from "@shared/contract";

/** The parts of the browser WebSocket we use (lets tests pass a fake). */
export interface SocketLike {
  onopen: (() => void) | null;
  onclose: ((e: { code: number }) => void) | null;
  onmessage: ((e: { data: string }) => void) | null;
  close(): void;
}

type Options = {
  url: string;
  Socket?: new (url: string) => SocketLike;
  /** Called on every (re)connect: refetch the issue here so nothing is stale. */
  onOpen: () => void;
  onIssue: (issue: PublicIssue) => void;
};

/** A WebSocket that reconnects until close() is called. */
export function createIssueConnection({ url, Socket, onOpen, onIssue }: Options) {
  const Impl = Socket ?? (WebSocket as unknown as new (url: string) => SocketLike);
  let socket: SocketLike;
  let stopped = false;
  let retry = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const open = () => {
    socket = new Impl(url);
    socket.onopen = () => {
      retry = 0;
      onOpen();
    };
    socket.onmessage = (e) => {
      const msg = JSON.parse(e.data) as IssueSocketMessage;
      if (msg.type === "issue.updated") onIssue(msg.issue);
    };
    socket.onclose = (e) => {
      if (stopped) return;
      // 1012 = server restarting (new deploy): reconnect at once. Otherwise back off.
      const delay = e.code === 1012 ? 0 : Math.min(1000 * 2 ** retry, 10_000);
      retry += 1;
      timer = setTimeout(open, delay);
    };
  };
  open();

  return {
    close() {
      stopped = true;
      clearTimeout(timer);
      socket.close();
    },
  };
}
