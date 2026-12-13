import { describe, expect, it } from "vitest";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createStore, fileBackend, memoryBackend, renameWithRetry } from "./store.ts";
import { sampleIssue } from "./testing.ts";

describe("store", () => {
  it("store survives hub reset: a new store on the same backend returns the issue", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "lemonaid-"));
    const first = createStore(fileBackend(dir));
    await first.putIssue(sampleIssue({ id: "abc" }));

    const second = createStore(fileBackend(dir)); // simulates the server waking up
    const got = await second.getIssue("abc");
    expect(got?.id).toBe("abc");
    expect(got?.landlordToken).toBe("land-abc");
  });

  it("returns null for an unknown issue", async () => {
    const store = createStore(memoryBackend());
    expect(await store.getIssue("nope")).toBeNull();
  });

  it("lists only open issues for the tick", async () => {
    const store = createStore(memoryBackend());
    await store.putIssue(sampleIssue({ id: "a", status: "fixed_pending" }));
    await store.putIssue(sampleIssue({ id: "b", status: "confirmed" }));
    await store.putIssue(sampleIssue({ id: "c", status: "claimed" }));
    const ids = (await store.listActiveIssues()).map((i) => i.id).sort();
    expect(ids).toEqual(["a", "c"]);
  });

  it("stores photos and reads the same bytes back", async () => {
    const store = createStore(memoryBackend());
    const bytes = new Uint8Array([1, 2, 3]);
    const { key, url } = await store.putPhoto(bytes, "image/jpeg");
    expect(url).toBe(`/api/photos/${key}`);
    const got = await store.getPhoto(key);
    expect(got?.contentType).toBe("image/jpeg");
    expect([...got!.bytes]).toEqual([1, 2, 3]);
  });
});

describe("renameWithRetry", () => {
  const busy = (code: string) => Object.assign(new Error(code), { code });

  it("retries while Windows holds the target (EPERM, EBUSY, EACCES), then succeeds", async () => {
    const codes = ["EPERM", "EBUSY", "EACCES"];
    let calls = 0;
    await renameWithRetry("a", "b", async () => {
      if (calls < codes.length) throw busy(codes[calls++]);
      calls++;
    }, 0);
    expect(calls).toBe(4);
  });

  it("gives up after the last try and rethrows", async () => {
    let calls = 0;
    const fail = async () => {
      calls++;
      throw busy("EPERM");
    };
    await expect(renameWithRetry("a", "b", fail, 0)).rejects.toMatchObject({ code: "EPERM" });
    expect(calls).toBe(8);
  });

  it("does not retry other errors", async () => {
    let calls = 0;
    const fail = async () => {
      calls++;
      throw busy("ENOENT");
    };
    await expect(renameWithRetry("a", "b", fail, 0)).rejects.toMatchObject({ code: "ENOENT" });
    expect(calls).toBe(1);
  });
});
