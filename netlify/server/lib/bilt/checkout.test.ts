import { describe, expect, it, vi } from "vitest";
import { createBiltCheckout, STOPGAP_ITEMS } from "./checkout.ts";

const TOKEN_URL = "https://staging.biltrewards.com/realms/enterprise-partner/protocol/openid-connect/token";
const SESSIONS_URL = "https://staging.partnerapi.biltrewards.com/partner/checkout/v1/checkout-sessions";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

/** A fake Bilt staging: counts token mints, answers session create and read. */
function fakeBilt(sessionStatus = "OPEN") {
  const calls: { url: string; init?: RequestInit }[] = [];
  let minted = 0;
  const fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    calls.push({ url: u, init });
    if (u === TOKEN_URL) {
      minted++;
      return json({ access_token: `token-${minted}`, expires_in: 900, token_type: "Bearer" });
    }
    if (u === SESSIONS_URL && init?.method === "POST") {
      return json({
        data: {
          sessionId: "sess_1",
          mode: "hosted",
          status: "OPEN",
          launchCode: "launch_1",
          launchCodeExpiresAt: "2026-12-13T06:00:00Z",
          expiresAt: "2026-12-13T06:30:00Z",
        },
      });
    }
    if (u === `${SESSIONS_URL}/sess_1`) return json({ data: { sessionId: "sess_1", status: sessionStatus } });
    return json({ error: { code: "NOT_FOUND" } }, 404);
  });
  return { fetch, calls, minted: () => minted };
}

describe("Bilt Checkout client", () => {
  it("token is reused until 60 s before expiry", async () => {
    const bilt = fakeBilt();
    let now = Date.parse("2026-12-13T05:00:00Z");
    const client = createBiltCheckout({ secret: "test-secret", fetch: bilt.fetch, now: () => now });

    await client.createStopgapSession("space_heater", "issue-1");
    expect(bilt.minted()).toBe(1);

    now += 839_000; // 61 s before the 900 s token expires
    await client.pollSession("sess_1");
    expect(bilt.minted()).toBe(1);

    now += 2_000; // inside the last 60 s: renew before it can expire mid-request
    await client.pollSession("sess_1");
    expect(bilt.minted()).toBe(2);

    const auth = bilt.calls.filter((c) => c.url !== TOKEN_URL).map((c) => new Headers(c.init?.headers).get("authorization"));
    expect(auth).toEqual(["Bearer token-1", "Bearer token-1", "Bearer token-2"]);
  });

  it("creates a hosted session with our own PRODUCT line item and returns the hosted page URL", async () => {
    const bilt = fakeBilt();
    const client = createBiltCheckout({ secret: "test-secret", fetch: bilt.fetch, now: () => Date.parse("2026-12-13T05:00:00Z") });

    const session = await client.createStopgapSession("leak_tray", "issue-1", "sg-1");

    expect(session).toMatchObject({
      sessionId: "sess_1",
      hostedUrl: "https://staging.biltrewards.com/checkout/sess_1#launchCode=launch_1",
      mode: "staging",
      expiresAt: "2026-12-13T06:30:00Z",
    });
    const create = bilt.calls.find((c) => c.url === SESSIONS_URL)!;
    const headers = new Headers(create.init?.headers);
    expect(headers.get("idempotency-key")).toBe("lemonaid-stopgap-issue-1-sg-1");
    const body = JSON.parse(String(create.init?.body));
    expect(body.lineItems).toEqual([
      {
        integratorSkuId: "lemonaid_leak_tray",
        title: STOPGAP_ITEMS.leak_tray.title,
        lineItemType: "PRODUCT",
        quantity: 1,
        unitPriceCents: STOPGAP_ITEMS.leak_tray.amountCents,
        amountCents: STOPGAP_ITEMS.leak_tray.amountCents,
        currency: "USD",
      },
    ]);
    expect(body.orderId).toBe("lemonaid_issue-1_sg-1");
  });

  it("reports paid only when Bilt says the session is COMPLETED", async () => {
    const open = createBiltCheckout({ secret: "s", fetch: fakeBilt("OPEN").fetch });
    const done = createBiltCheckout({ secret: "s", fetch: fakeBilt("COMPLETED").fetch });
    expect(await open.pollSession("sess_1")).toBe("pending");
    expect(await done.pollSession("sess_1")).toBe("paid");
  });

  it("surfaces Bilt's error code without the secret", async () => {
    const fetch = vi.fn(async (url: string | URL | Request) =>
      String(url) === TOKEN_URL ? json({ access_token: "t", expires_in: 900 }) : json({ error: { code: "LINE_ITEM_INVALID", message: "bad" } }, 400),
    );
    const client = createBiltCheckout({ secret: "very-secret", fetch });
    const err = await client.createStopgapSession("space_heater", "issue-1").catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toContain("LINE_ITEM_INVALID");
    expect((err as Error).message).not.toContain("very-secret");
  });

  it("mock mode (no secret) never calls the network and confirms payment after a short wait", async () => {
    const fetch = vi.fn();
    let now = Date.parse("2026-12-13T05:00:00Z");
    const client = createBiltCheckout({ secret: undefined, fetch, now: () => now });

    const session = await client.createStopgapSession("space_heater", "issue-1");
    expect(session.mode).toBe("mock");
    expect(session.sessionId).toMatch(/^mock_/);
    expect(await client.pollSession(session.sessionId)).toBe("pending");
    now += 10_000;
    expect(await client.pollSession(session.sessionId)).toBe("paid");
    expect(fetch).not.toHaveBeenCalled();
  });
});
