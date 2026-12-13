import { describe, expect, it, vi } from "vitest";
import { createIssueConnection, type SocketLike } from "./issueConnection.ts";

class FakeSocket implements SocketLike {
  static all: FakeSocket[] = [];
  onopen: (() => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  closed = false;
  url: string;
  constructor(url: string) {
    this.url = url;
    FakeSocket.all.push(this);
  }
  close() {
    this.closed = true;
  }
}

describe("issue connection", () => {
  it("useIssue refetches on reconnect: onOpen fires again after the socket drops", () => {
    vi.useFakeTimers();
    FakeSocket.all = [];
    const onOpen = vi.fn();
    const conn = createIssueConnection({
      url: "ws://x/ws?issue=a",
      Socket: FakeSocket,
      onOpen,
      onIssue: () => {},
    });

    FakeSocket.all[0].onopen?.();
    expect(onOpen).toHaveBeenCalledTimes(1);

    FakeSocket.all[0].onclose?.({ code: 1006 });
    vi.advanceTimersByTime(1000);
    expect(FakeSocket.all).toHaveLength(2);
    FakeSocket.all[1].onopen?.();
    expect(onOpen).toHaveBeenCalledTimes(2); // caller refetches here

    conn.close();
    FakeSocket.all[1].onclose?.({ code: 1000 });
    vi.advanceTimersByTime(10_000);
    expect(FakeSocket.all).toHaveLength(2); // no reconnect after close()
    vi.useRealTimers();
  });

  it("passes issue.updated messages through", () => {
    FakeSocket.all = [];
    const onIssue = vi.fn();
    createIssueConnection({ url: "ws://x", Socket: FakeSocket, onOpen: () => {}, onIssue });
    FakeSocket.all[0].onmessage?.({ data: JSON.stringify({ type: "issue.updated", issue: { id: "a" } }) });
    expect(onIssue).toHaveBeenCalledWith({ id: "a" });
  });
});
