// The repair record as a service: load, check the role, bring the status up to
// date, apply one action, save, publish. Every response is token-free.
import type {
  CreateIssueResponse,
  IssueResponse,
  RepairIssue,
  Role,
  VerifiedResident,
} from "../../../shared/contract.ts";
import {
  assertCanUploadAfterPhoto,
  confirmFix,
  markStillLeaking,
  recordAfterPhoto,
  resolveStatus,
  type ColdNightSince,
} from "./attempts.ts";
import { hasPhotoHash, precheck as realPrecheck, rememberPhotoHash, sha256Hex } from "./ai/precheck.ts";
import { backdateIssue } from "./demo.ts";
import { ActionError, claimIssue, createIssue, issueLinks, parseCreateRequest, recordNotice, roleFor } from "./issues.ts";
import { toPublic, type Hub } from "./realtime.ts";
import type { Store } from "./store.ts";

export type IssueServiceDeps = {
  getStore: () => Promise<Store>;
  hub: Pick<Hub, "publish">;
  coldNightSince: ColdNightSince;
  now?: () => Date;
  precheck?: typeof realPrecheck;
  /** Bilt lease check for the confirm step (T15). Optional. */
  verifyResident?: (unit: string) => Promise<VerifiedResident | null>;
};

export type AfterPhotoUpload = { bytes: Uint8Array; contentType: string; capturedAt: string };

const NOT_FOUND = "We couldn't find this repair. Check the link.";

/** Key of a photo stored by POST /api/photos, from its URL. */
function photoKey(url: string): string | null {
  const m = /^\/api\/photos\/([^/?#]+)$/.exec(url);
  return m ? decodeURIComponent(m[1]) : null;
}

export function createIssueService(deps: IssueServiceDeps) {
  const clock = deps.now ?? (() => new Date());
  const runPrecheck = deps.precheck ?? realPrecheck;

  // One action at a time per issue (single server instance), so two taps or a
  // read racing a write never lose an event.
  const queues = new Map<string, Promise<unknown>>();
  function locked<T>(id: string, fn: () => Promise<T>): Promise<T> {
    const prev = queues.get(id) ?? Promise.resolve();
    const run = prev.then(fn, fn);
    const tail = run.catch(() => {});
    queues.set(id, tail);
    void tail.then(() => {
      if (queues.get(id) === tail) queues.delete(id);
    });
    return run;
  }

  async function load(store: Store, id: string): Promise<RepairIssue> {
    const issue = await store.getIssue(id);
    if (!issue) throw new ActionError(404, NOT_FOUND);
    return issue;
  }

  async function save(store: Store, before: RepairIssue, after: RepairIssue) {
    if (after === before) return;
    await store.putIssue(after);
    deps.hub.publish(after);
  }

  /** Load, resolve the clock, apply `action` (null = no change), save and publish. */
  function mutate(
    id: string,
    token: string | undefined,
    action: (issue: RepairIssue, role: Role, now: Date) => RepairIssue | null | Promise<RepairIssue | null>,
  ): Promise<IssueResponse> {
    return locked(id, async () => {
      const store = await deps.getStore();
      const loaded = await load(store, id);
      const role = roleFor(loaded, token);
      const now = clock();
      const current = await resolveStatus(loaded, now, deps.coldNightSince);
      const next = (await action(current, role, now)) ?? current;
      await save(store, loaded, next);
      return { issue: toPublic(next, now, role), role };
    });
  }

  return {
    async create(body: unknown): Promise<CreateIssueResponse> {
      const req = parseCreateRequest(body);
      const issue = createIssue(req, clock());
      const store = await deps.getStore();
      await store.putIssue(issue);
      deps.hub.publish(issue);
      return { issue: toPublic(issue), ...issueLinks(issue) };
    },

    /** Role from the token; the 72-hour window is applied and saved on read. */
    get(id: string, token?: string): Promise<IssueResponse> {
      return mutate(id, token, () => null);
    },

    notice(id: string, token?: string) {
      return mutate(id, token, recordNotice);
    },

    claim(id: string, token?: string) {
      return mutate(id, token, claimIssue);
    },

    async afterPhoto(id: string, token: string | undefined, upload: AfterPhotoUpload): Promise<IssueResponse> {
      const store = await deps.getStore();
      const issue = await load(store, id);
      const role = roleFor(issue, token);
      assertCanUploadAfterPhoto(await resolveStatus(issue, clock(), deps.coldNightSince), role);

      // The model call can take seconds, so it runs outside the lock; the
      // action below checks the state again before recording.
      const key = photoKey(issue.beforePhotoUrl);
      const before = key ? await store.getPhoto(key) : null;
      const result = await runPrecheck(
        before?.bytes ?? new Uint8Array(),
        upload.bytes,
        { category: issue.category, detected: issue.detected },
        { capturedAt: upload.capturedAt, lang: issue.lang },
        { now: clock, isKnownPhoto: (sha) => hasPhotoHash(store.backend, sha) },
      );
      const saved = await store.putPhoto(upload.bytes, upload.contentType);
      await rememberPhotoHash(store.backend, sha256Hex(upload.bytes), saved.url, clock());

      return mutate(id, token, (current, r, now) =>
        recordAfterPhoto(current, r, { photoUrl: saved.url, precheck: result }, now),
      );
    },

    /** Clock tick (T10): bring one stored issue up to date. True if it changed (saved and published). */
    refresh(id: string): Promise<boolean> {
      return locked(id, async () => {
        const store = await deps.getStore();
        const loaded = await load(store, id);
        const next = await resolveStatus(loaded, clock(), deps.coldNightSince);
        await save(store, loaded, next);
        return next !== loaded;
      });
    },

    /**
     * Demo only (POST /api/demo/backdate/:id): moves every stored time on the
     * record `hours` into the past, then re-resolves the status for now (a fix
     * pending for 72 hours closes as not disputed), saves and publishes.
     */
    backdate(id: string, hours: number): Promise<IssueResponse> {
      return locked(id, async () => {
        const store = await deps.getStore();
        const loaded = await load(store, id);
        const now = clock();
        const next = await resolveStatus(backdateIssue(loaded, hours), now, deps.coldNightSince);
        await save(store, loaded, next);
        return { issue: toPublic(next, now), role: "tenant" as const };
      });
    },

    stillLeaking(id: string, token?: string) {
      return mutate(id, token, markStillLeaking);
    },

    /**
     * Applies any other action to the record under the same lock, clock and
     * publish rules (feature routes such as book-pro use this). The action
     * checks the role itself and returns null for no change.
     */
    update(
      id: string,
      token: string | undefined,
      action: (issue: RepairIssue, role: Role, now: Date) => RepairIssue | null | Promise<RepairIssue | null>,
    ) {
      return mutate(id, token, action);
    },

    /** The raw stored record for a role check that needs the link tokens. Never send it to a client. */
    async loadWithRole(id: string, token?: string): Promise<{ issue: RepairIssue; role: Role }> {
      const issue = await load(await deps.getStore(), id);
      return { issue, role: roleFor(issue, token) };
    },

    confirm(id: string, token?: string) {
      return mutate(id, token, async (issue, role, now) => {
        confirmFix(issue, role, now); // validate before asking for a lease
        const verified = deps.verifyResident ? await deps.verifyResident(issue.unit).catch(() => null) : null;
        return confirmFix(issue, role, now, verified);
      });
    },
  };
}

export type IssueService = ReturnType<typeof createIssueService>;
