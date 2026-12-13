// Send a stopgap via Bilt Checkout (T14, P2). Real Bilt Checkout staging:
// client-credentials token, a hosted one-time session with our own PRODUCT
// line item, and session reads to learn when it is paid (no webhooks for us).
// Mock mode (MOCK_BILT=1 or no BILT_CLIENT_SECRET) uses fixtures/bilt/.
import { randomBytes } from "node:crypto";
import type { StopgapItem } from "../../../../shared/contract.ts";
import { MOCK_STOPGAP_SESSION_PREFIX, STOPGAP_PRICE_CENTS } from "../../../../shared/contract.ts";
import { fixture, isMock } from "../mock.ts";

const TOKEN_URL = "https://staging.biltrewards.com/realms/enterprise-partner/protocol/openid-connect/token";
const SESSIONS_URL = "https://staging.partnerapi.biltrewards.com/partner/checkout/v1/checkout-sessions";
const CHECKOUT_PAGE = "https://staging.biltrewards.com/checkout";
const CLIENT_ID = "partner-bilt-hackathon";
/** Tokens last 900 s with no refresh token; mint a new one this long before expiry. */
const RENEW_BEFORE_MS = 60_000;
const SESSION_MS = 30 * 60_000;
/** Mock checkout "pays" this long after it starts, so the demo shows the pending state. */
const MOCK_PAID_AFTER_MS = 8_000;
const TIMEOUT_MS = 15_000;

/** Our own line items. Staging does not move money; prices are what a landlord would pay. */
export const STOPGAP_ITEMS: Record<StopgapItem, { title: string; amountCents: number; sku: string; label: string }> = {
  space_heater: {
    title: "Space heater for a tenant during a heat outage",
    amountCents: STOPGAP_PRICE_CENTS.space_heater,
    sku: "lemonaid_space_heater",
    label: "a space heater",
  },
  leak_tray: {
    title: "Leak tray and absorbent pads for a tenant during a leak",
    amountCents: STOPGAP_PRICE_CENTS.leak_tray,
    sku: "lemonaid_leak_tray",
    label: "a leak tray",
  },
};

export type StopgapSession = {
  sessionId: string;
  /** Bilt's hosted checkout page with the one-time launch code (about 5 min). Empty in mock mode. */
  hostedUrl: string;
  mode: "staging" | "mock";
  expiresAt: string;
};

export type SessionStatus = "pending" | "paid";

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export type BiltCheckoutDeps = {
  secret: string | undefined;
  /** Force mock mode even with a secret (MOCK_BILT=1). */
  mock?: boolean;
  fetch?: FetchLike;
  now?: () => number;
};

/** A Bilt call that failed. The message names Bilt's error code and never carries the secret. */
export class BiltCheckoutError extends Error {}

type SessionData = {
  sessionId?: string;
  status?: string;
  launchCode?: string;
  expiresAt?: string;
};

async function readJson(res: Response): Promise<Record<string, unknown> | null> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function errorCode(body: Record<string, unknown> | null): string {
  const err = body?.error;
  if (err && typeof err === "object" && typeof (err as { code?: unknown }).code === "string") return (err as { code: string }).code;
  if (typeof err === "string") return err; // Keycloak token errors
  return "no error code";
}

const isMockSession = (sessionId: string) => sessionId.startsWith(MOCK_STOPGAP_SESSION_PREFIX);

/** Mock session ids carry their start time, so a server restart keeps the demo going. */
function mockStartedAt(sessionId: string): number {
  return parseInt(sessionId.slice(MOCK_STOPGAP_SESSION_PREFIX.length).split("_")[0] ?? "", 36);
}

export function createBiltCheckout(deps: BiltCheckoutDeps) {
  const doFetch: FetchLike = deps.fetch ?? ((url, init) => fetch(url, init));
  const now = deps.now ?? Date.now;
  const mock = Boolean(deps.mock) || !deps.secret;

  let cached: { token: string; expiresAt: number } | null = null;
  let minting: Promise<string> | null = null;

  async function call(url: string, init: RequestInit): Promise<Response> {
    try {
      return await doFetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      throw new BiltCheckoutError("Bilt Checkout did not answer. Try again in a moment.");
    }
  }

  async function mint(): Promise<string> {
    const startedAt = now(); // count the lifetime from before the request: never late
    const res = await call(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "client_credentials", client_id: CLIENT_ID, client_secret: deps.secret ?? "" }),
    });
    const body = await readJson(res);
    if (!res.ok || typeof body?.access_token !== "string") {
      throw new BiltCheckoutError(`Bilt Checkout sign-in failed (HTTP ${res.status}, ${errorCode(body)}).`);
    }
    const lifetime = typeof body.expires_in === "number" ? body.expires_in * 1000 : 900_000;
    cached = { token: body.access_token, expiresAt: startedAt + lifetime };
    return body.access_token;
  }

  /** The cached token until 60 s before it expires; one mint at a time. */
  function token(): Promise<string> {
    if (cached && now() < cached.expiresAt - RENEW_BEFORE_MS) return Promise.resolve(cached.token);
    minting ??= mint().finally(() => {
      minting = null;
    });
    return minting;
  }

  /** An authorized partner API call. A 401 (token revoked early) mints once and retries. */
  async function partner(url: string, init: RequestInit = {}): Promise<SessionData> {
    for (let attempt = 0; ; attempt++) {
      const headers = new Headers(init.headers);
      headers.set("authorization", `Bearer ${await token()}`);
      headers.set("accept", "application/json");
      const res = await call(url, { ...init, headers });
      if (res.status === 401 && attempt === 0) {
        cached = null;
        continue;
      }
      const body = await readJson(res);
      if (!res.ok) throw new BiltCheckoutError(`Bilt Checkout said ${errorCode(body)} (HTTP ${res.status}).`);
      return ((body?.data ?? {}) as SessionData);
    }
  }

  /** A session from Bilt's response data; the hosted page carries the one-time launch code. */
  function toSession(data: SessionData): StopgapSession {
    if (!data.sessionId || !data.launchCode) throw new BiltCheckoutError("Bilt Checkout did not return a session.");
    return {
      sessionId: data.sessionId,
      hostedUrl: `${CHECKOUT_PAGE}/${encodeURIComponent(data.sessionId)}#launchCode=${encodeURIComponent(data.launchCode)}`,
      mode: "staging",
      expiresAt: data.expiresAt ?? new Date(now() + SESSION_MS).toISOString(),
    };
  }

  /** The recorded staging response with a fresh id and expiry. No page to open, so no URL. */
  function mockSession(): StopgapSession {
    const sample = fixture<{ data: SessionData }>("bilt/checkout-session.json").data;
    const started = now();
    const session = toSession({
      ...sample,
      sessionId: `${MOCK_STOPGAP_SESSION_PREFIX}${started.toString(36)}_${randomBytes(4).toString("hex")}`,
      expiresAt: new Date(started + SESSION_MS).toISOString(),
    });
    return { ...session, hostedUrl: "", mode: "mock" };
  }

  return {
    mock,

    /**
     * Opens a hosted Bilt Checkout session for one stopgap. `key` makes it
     * repeatable: the same key returns the same open session with a fresh
     * launch code (Bilt's Idempotency-Key replay), so "open again" works after
     * the 5-minute launch code runs out.
     */
    async createStopgapSession(item: StopgapItem, issueId: string, key: string = randomBytes(6).toString("hex")): Promise<StopgapSession> {
      if (mock) return mockSession();
      const line = STOPGAP_ITEMS[item];
      const data = await partner(SESSIONS_URL, {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": `lemonaid-stopgap-${issueId}-${key}` },
        body: JSON.stringify({
          integratorCustomerId: `lemonaid_landlord_${issueId}`,
          orderId: `lemonaid_${issueId}_${key}`,
          lineItems: [
            {
              integratorSkuId: line.sku,
              title: line.title,
              lineItemType: "PRODUCT", // SERVICE is rejected for this merchant
              quantity: 1,
              unitPriceCents: line.amountCents,
              amountCents: line.amountCents,
              currency: "USD",
            },
          ],
          metadata: { source: "lemonaid", issueId, item },
        }),
      });
      return toSession(data);
    },

    /** Reads the session from Bilt. Paid only when Bilt reports it COMPLETED (captured). */
    async pollSession(sessionId: string): Promise<SessionStatus> {
      if (isMockSession(sessionId)) return now() - mockStartedAt(sessionId) >= MOCK_PAID_AFTER_MS ? "paid" : "pending";
      if (mock) return "pending"; // a real session but no secret any more: never invent "paid"
      const data = await partner(`${SESSIONS_URL}/${encodeURIComponent(sessionId)}`);
      return data.status === "COMPLETED" || data.status === "CAPTURED" ? "paid" : "pending";
    },
  };
}

export type BiltCheckout = ReturnType<typeof createBiltCheckout>;

let client: BiltCheckout | null = null;
/** The app's client, built on first use so it reads the env the server started with. */
function app(): BiltCheckout {
  client ??= createBiltCheckout({ secret: process.env.BILT_CLIENT_SECRET, mock: isMock("bilt") });
  return client;
}

export function createStopgapSession(item: StopgapItem, issueId: string, key?: string): Promise<StopgapSession> {
  return app().createStopgapSession(item, issueId, key);
}

export function pollSession(sessionId: string): Promise<SessionStatus> {
  return app().pollSession(sessionId);
}

/** "staging" when a Bilt Checkout secret is set (and MOCK_BILT is not 1), else "mock". */
export function checkoutMode(): StopgapSession["mode"] {
  return app().mock ? "mock" : "staging";
}
