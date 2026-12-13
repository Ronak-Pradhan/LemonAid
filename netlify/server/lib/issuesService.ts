// The repair record as a service: load, check the role, bring the status up to
// date, apply one action, save, publish. Every response is token-free.
import type {
  CreateIssueRequest,
  CreateIssueResponse,
  IssueResponse,
  LandlordLinkResponse,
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
import { settlePayOnProof } from "./bilt/payOnProof.ts";
import { backdateIssue } from "./demo.ts";
import {
  ActionError,
  appendEvent,
  claimIssue,
  createIssue,
  issueLinks,
  parseCreateRequest,
  recordNotice,
  requireRole,
  roleFor,
} from "./issues.ts";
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

/** Who carried out an action for the resident. "mcp" = an AI agent through the MCP server (Bilt P6). */
export type ActionOptions = { via?: "mcp" };

/**
 * Marks the resident's events added after the first `from` with params.via, so
 * screens can label them. Only the resident's own lines: the agent acts for the
 * resident; what the system does in response (a release, a closed attempt) is not the agent's doing.
 */
export function tagVia(issue: RepairIssue, from: number, via: ActionOptions["via"]): RepairIssue {
  if (!via || issue.events.length <= from) return issue;
  const events = issue.events.map((e, i) => (i < from || e.actor !== "tenant" ? e : { ...e, params: { ...e.params, via } }));
  return { ...issue, events };
}

/** The record after one change: payment follows the repair (P4), never the other way round. */
function settle(before: RepairIssue, after: RepairIssue, now: Date, opts: ActionOptions = {}): RepairIssue {
  if (after === before) return after;
  return tagVia(settlePayOnProof(before, after, now), before.events.length, opts.via);
}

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
    opts: ActionOptions = {},
  ): Promise<IssueResponse> {
    return locked(id, async () => {
      const store = await deps.getStore();
      const loaded = await load(store, id);
      const role = roleFor(loaded, token);
      const now = clock();
      const current = await resolveStatus(loaded, now, deps.coldNightSince);
      // The clock may have closed the repair on this read; that is the system's
      // doing, so only the action's own events carry `via`.
      const resolved = settle(loaded, current, now);
      const acted = (await action(resolved, role, now)) ?? resolved;
      const next = settle(resolved, acted, now, opts);
      await save(store, loaded, next);
      return { issue: toPublic(next, now, role), role };
    });
  }

  /**
   * Creates a record from an already checked request (the MCP tool builds its
   * own). `beforePhotoUrl` may be empty: the resident adds the photo later.
   */
  async function createRecord(req: CreateIssueRequest, opts: ActionOptions = {}): Promise<CreateIssueResponse> {
    const created = createIssue(req, clock());
    // Links never go through MCP; the tenant page hands the landlord link over once.
    const issue = tagVia(opts.via === "mcp" ? { ...created, landlordLinkPending: true } : created, 0, opts.via);
    const store = await deps.getStore();
    await store.putIssue(issue);
    deps.hub.publish(issue);
    return { issue: toPublic(issue), ...issueLinks(issue) };
  }

  return {
    async create(body: unknown): Promise<CreateIssueResponse> {
      const req = parseCreateRequest(body);
      return createRecord(req);
    },

    createRecord,

    /**
     * The one-time landlord link handoff for a record an agent filed (P6). Only the
     * resident's page, only once; later calls are refused, like the web flow that
     * shows the link only to the browser that created the record.
     */
    landlordLinkOnce(id: string, token?: string): Promise<LandlordLinkResponse> {
      return locked(id, async () => {
        const store = await deps.getStore();
        const issue = await load(store, id);
        requireRole(roleFor(issue, token), ["tenant"], "Only the resident's page can get the landlord link.");
        if (!issue.landlordLinkPending) throw new ActionError(409, "The landlord link was already handed out for this repair.");
        const { landlordLinkPending: _done, ...rest } = issue;
        await store.putIssue(rest);
        deps.hub.publish(rest);
        return { landlordUrl: issueLinks(issue).landlordUrl };
      });
    },

    /** The resident adds the photo of the problem to a record filed without one (an agent filed it from text). */
    async beforePhoto(id: string, token: string | undefined, upload: Omit<AfterPhotoUpload, "capturedAt">): Promise<IssueResponse> {
      const store = await deps.getStore();
      const check = (issue: RepairIssue, role: Role) => {
        requireRole(role, ["tenant"], "Only the resident can add the photo of the problem.");
        if (issue.beforePhotoUrl) throw new ActionError(409, "This repair already has a photo of the problem.");
      };
      const first = await load(store, id);
      check(first, roleFor(first, token));
      const saved = await store.putPhoto(upload.bytes, upload.contentType);
      await rememberPhotoHash(store.backend, sha256Hex(upload.bytes), saved.url, clock());
      return mutate(id, token, (current, role, now) => {
        check(current, role);
        return appendEvent(
          { ...current, beforePhotoUrl: saved.url },
          { actor: "tenant", kind: "before_photo.added", text: "Resident added a photo of the problem." },
          now,
        );
      });
    },

    /** Role from the token; the 72-hour window is applied and saved on read. */
    get(id: string, token?: string): Promise<IssueResponse> {
      return mutate(id, token, () => null);
    },

    notice(id: string, token?: string, opts?: ActionOptions) {
      return mutate(id, token, recordNotice, opts);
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
        const now = clock();
        const next = settle(loaded, await resolveStatus(loaded, now, deps.coldNightSince), now);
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
        const moved = backdateIssue(loaded, hours);
        const next = settle(moved, await resolveStatus(moved, now, deps.coldNightSince), now);
        await save(store, loaded, next);
        return { issue: toPublic(next, now), role: "tenant" as const };
      });
    },

    stillLeaking(id: string, token?: string, opts?: ActionOptions) {
      return mutate(id, token, markStillLeaking, opts);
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
      opts?: ActionOptions,
    ) {
      return mutate(id, token, action, opts);
    },

    /** The raw stored record for a role check that needs the link tokens. Never send it to a client. */
    async loadWithRole(id: string, token?: string): Promise<{ issue: RepairIssue; role: Role }> {
      const issue = await load(await deps.getStore(), id);
      return { issue, role: roleFor(issue, token) };
    },

    confirm(id: string, token?: string, opts?: ActionOptions) {
      return mutate(
        id,
        token,
        async (issue, role, now) => {
          confirmFix(issue, role, now); // validate before asking for a lease
          const verified = deps.verifyResident ? await deps.verifyResident(issue.unit).catch(() => null) : null;
          return confirmFix(issue, role, now, verified);
        },
        opts,
      );
    },
  };
}

export type IssueService = ReturnType<typeof createIssueService>;
