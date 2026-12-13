import { describe, expect, it, vi } from "vitest";
import type { PrecheckResult, RepairIssue } from "../../../../shared/contract.ts";
import { bookPro, cancelBooking } from "../../routes/landlord.ts";
import { createIssueService } from "../issuesService.ts";
import { buildProofPackage } from "../proof.ts";
import { toPublic } from "../realtime.ts";
import { createStore, memoryBackend } from "../store.ts";
import { sampleIssue } from "../testing.ts";
import { parseHoldAmount, settlePayOnProof } from "./payOnProof.ts";

const PASS: PrecheckResult = { sameSpot: true, problemGone: true, reused: false, fresh: true, pass: true, reasons: [] };
const T0 = Date.parse("2026-12-12T16:00:00.000Z");

async function setup(overrides: Partial<RepairIssue> = {}) {
  const store = createStore(memoryBackend());
  const issue = sampleIssue({
    status: "claimed",
    noticeSentAt: "2026-12-12T15:30:00.000Z",
    claimedAt: "2026-12-12T16:00:00.000Z",
    attempts: [{ n: 1, startedAt: "2026-12-12T16:00:00.000Z" }],
    ...overrides,
  });
  await store.putIssue(issue);
  let now = new Date(T0 + 3600_000);
  const service = createIssueService({
    getStore: async () => store,
    hub: { publish: vi.fn() },
    coldNightSince: async () => true,
    now: () => now,
    precheck: async () => PASS,
  });
  const landlord = issue.landlordToken;
  const advance = (hours: number) => (now = new Date(now.getTime() + hours * 3600_000));
  const book = (amountUsd: unknown = 240) =>
    service.update(issue.id, landlord, (i, role, at) =>
      bookPro(i, role, { pro: { name: "Ortiz Plumbing", license: "MP-1234" }, payOnProof: { amountUsd } }, at),
    );
  const fix = () =>
    service.afterPhoto(issue.id, landlord, { bytes: new Uint8Array([1, 2, 3]), contentType: "image/jpeg", capturedAt: now.toISOString() });
  const saved = async () => (await store.getIssue(issue.id))!;
  return { store, issue, service, landlord, advance, book, fix, saved };
}

describe("pay on proof (Bilt P4)", () => {
  it("holds the quoted amount when the landlord books a pro, without touching the status", async () => {
    const { book, saved } = await setup();
    const res = await book("$240.50");
    expect(res.issue.status).toBe("claimed");
    const s = await saved();
    expect(s.payOnProof).toMatchObject({ amountUsd: 240.5, state: "held", pro: "Ortiz Plumbing" });
    expect(s.events.map((e) => e.kind)).toEqual(["pro.booked", "pay.held"]);
    expect(s.attempts).toHaveLength(1);
  });

  it("refuses a bad amount and books nothing", async () => {
    const { book, saved } = await setup();
    await expect(book(-5)).rejects.toMatchObject({ status: 400 });
    await expect(book("abc")).rejects.toMatchObject({ status: 400 });
    await expect(book(1_000_000)).rejects.toMatchObject({ status: 400 });
    const s = await saved();
    expect(s.events).toHaveLength(0);
    expect(s.payOnProof).toBeUndefined();
    expect(parseHoldAmount("1,250.004")).toBe(1250);
  });

  it("allows one hold at a time", async () => {
    const { book } = await setup();
    await book(100);
    await expect(book(200)).rejects.toMatchObject({ status: 409 });
  });

  it("releases to the pro when the resident confirms", async () => {
    const { service, issue, book, fix, saved } = await setup();
    await book();
    await fix();
    const res = await service.confirm(issue.id);
    expect(res.issue.status).toBe("confirmed");
    const s = await saved();
    expect(s.payOnProof).toMatchObject({ state: "released" });
    expect(s.payOnProof?.releasedAt).toBeDefined();
    const released = s.events.at(-1)!;
    expect(released).toMatchObject({ kind: "pay.released", actor: "system", params: { how: "confirmed" } });
  });

  it("releases when 72 hours pass undisputed (on read and on the clock tick)", async () => {
    const { service, issue, book, fix, advance, saved } = await setup();
    await book();
    await fix();
    advance(73);
    expect(await service.refresh(issue.id)).toBe(true);
    const s = await saved();
    expect(s.status).toBe("not_disputed");
    expect(s.payOnProof?.state).toBe("released");
    expect(s.events.at(-1)).toMatchObject({ kind: "pay.released", params: { how: "not_disputed" } });
  });

  it("keeps the payment held for attempt 2 when the resident disputes", async () => {
    const { service, issue, book, fix, saved } = await setup();
    await book();
    await fix();
    const res = await service.stillLeaking(issue.id);
    expect(res.issue.status).toBe("claimed");
    const s = await saved();
    expect(s.payOnProof?.state).toBe("held");
    expect(s.attempts).toHaveLength(2);
    expect(s.events.at(-1)).toMatchObject({ kind: "pay.kept", params: { n: 2 } });
  });

  it("voids the hold when the landlord cancels the booking; status stays", async () => {
    const { service, issue, landlord, book, saved } = await setup();
    await book();
    const res = await service.update(issue.id, landlord, cancelBooking);
    expect(res.issue.status).toBe("claimed");
    const s = await saved();
    expect(s.payOnProof).toMatchObject({ state: "voided" });
    expect(s.events.slice(-2).map((e) => e.kind)).toEqual(["pro.booking_cancelled", "pay.voided"]);
    // A new booking may hold again after a void, and the same pro can be rebooked.
    await book(150);
    expect((await saved()).payOnProof).toMatchObject({ state: "held", amountUsd: 150 });
  });

  it("refuses to cancel without a booking, and only for the landlord", async () => {
    const { service, issue, landlord, book } = await setup();
    await expect(service.update(issue.id, landlord, cancelBooking)).rejects.toMatchObject({ status: 409 });
    await book();
    await expect(service.update(issue.id, undefined, cancelBooking)).rejects.toMatchObject({ status: 403 });
    await expect(service.update(issue.id, issue.proToken, cancelBooking)).rejects.toMatchObject({ status: 403 });
  });

  it("never makes the status wait on payment", async () => {
    // Without any hold, the same steps reach the same statuses.
    for (const withHold of [true, false]) {
      const { service, issue, book, fix, advance, saved } = await setup();
      if (withHold) await book();
      expect((await fix()).issue.status).toBe("fixed_pending");
      advance(73);
      expect((await service.get(issue.id)).issue.status).toBe("not_disputed");
      expect((await saved()).payOnProof?.state).toBe(withHold ? "released" : undefined);
    }
    // settlePayOnProof never changes status, attempts or the clock.
    const before = sampleIssue({ status: "fixed_pending", payOnProof: { amountUsd: 10, state: "held", heldAt: "2026-12-12T16:00:00.000Z" } });
    const after = { ...before, status: "confirmed" as const };
    const settled = settlePayOnProof(before, after, new Date());
    expect(settled.status).toBe("confirmed");
    expect(settled.attempts).toBe(after.attempts);
    expect(settled.noticeSentAt).toBe(after.noticeSentAt);
  });

  it("shows the resident that a payment is held, but not the amount; the proof has one line and no amount", async () => {
    const { book, saved } = await setup();
    await book(240);
    const s = await saved();
    const tenant = toPublic(s, new Date(), "tenant");
    expect(tenant.payOnProof).toMatchObject({ state: "held" });
    expect(tenant.payOnProof?.amountUsd).toBeUndefined();
    expect(JSON.stringify(tenant)).not.toContain("240");
    expect(toPublic(s, new Date(), "landlord").payOnProof?.amountUsd).toBe(240);
    expect(toPublic(s, new Date(), "pro").payOnProof?.amountUsd).toBe(240);
    const proof = buildProofPackage(toPublic(s, new Date(), "landlord"), new Date());
    expect(proof.payOnProof).toMatch(/^Pay on proof \(Prototype of a Bilt capability, no money moved\)/);
    expect(proof.payOnProof).not.toContain("240");
  });
});
