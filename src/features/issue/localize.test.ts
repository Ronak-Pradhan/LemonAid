import { describe, expect, it } from "vitest";
import type { IssueEvent, PrecheckResult, PublicIssue } from "@shared/contract";
import { eventText } from "./eventText.ts";
import { precheckRows } from "./precheckRows.ts";

const t = (k: string) => ({ "cat.plumbing": "Plomería" })[k] ?? k;
const issue = {
  unit: "4B",
  lang: "es",
  category: "plumbing",
  detected: [{ category: "plumbing", label: "Fuga en la válvula", label_en: "Leak at the valve", severity: "medium", evidence: "", confidence: 0.9 }],
} as unknown as PublicIssue;
const ev = (e: Partial<IssueEvent>): IssueEvent => ({ at: "2026-12-13T06:00:00.000Z", actor: "system", kind: "x", text: "English text.", ...e });

describe("eventText", () => {
  it("localizes persisted filing states without treating demo as confirmation", () => {
    expect(eventText(ev({ kind: "string.filing", params: { state: "submitted" } }), issue, "es", t)).toBe("NYC311 confirmó la recepción de la queja.");
    expect(eventText(ev({ kind: "string.filing", params: { state: "demo" } }), issue, "es", t)).toBe("Demostración completada. Resultado simulado.");
    expect(eventText(ev({ kind: "string.filing", params: { state: "unknown" } }), issue, "es", t)).toContain("desconocido");
  });
  it("shows the server text in English", () => {
    expect(eventText(ev({ kind: "claimed", text: "Landlord claimed the repair. Attempt 1 started.", params: { n: 1 } }), issue, "en", t)).toBe(
      "Landlord claimed the repair. Attempt 1 started.",
    );
  });

  it("builds Spanish from kind and params", () => {
    expect(eventText(ev({ kind: "created", actor: "tenant", params: { unit: "4B" } }), issue, "es", t)).toBe(
      "El residente abrió un registro de reparación para el apto. 4B: Fuga en la válvula.",
    );
    expect(
      eventText(ev({ kind: "attempt.after_photo", actor: "pro", params: { n: 2, pass: false, estimated: false, failed: "problemGone,fresh" } }), issue, "es", t),
    ).toBe("El técnico subió una foto de después para el intento 2. No pasó la revisión de la foto: el problema sigue visible; no se tomó en los últimos 10 minutos.");
    expect(eventText(ev({ kind: "attempt.still_leaking", actor: "tenant", params: { n: 1, next: 2 } }), issue, "es", t)).toBe(
      "El residente dice que el problema sigue después del intento 1. Empezó el intento 2.",
    );
    expect(eventText(ev({ kind: "stopgap.paid", params: { item: "leak_tray" } }), issue, "es", t)).toBe("Bilt Checkout confirmó el pago de una bandeja para goteras.");
    expect(eventText(ev({ kind: "string.step", params: { step: "review" } }), issue, "es", t)).toBe("Se detuvo en Revisar. No se presentó nada.");
  });

  it("builds Chinese, Hindi and Bengali lines too, never the English text", () => {
    const e = ev({ kind: "attempt.still_leaking", actor: "tenant", params: { n: 1, next: 2 } });
    for (const lang of ["zh", "hi", "bn"]) {
      const line = eventText(e, issue, lang, t);
      expect(line).not.toBe("English text.");
      expect(line).toContain("1");
      expect(line).toContain("2");
    }
    const step = ev({ kind: "string.step", params: { step: "review" } });
    expect(eventText(step, issue, "zh", t)).not.toBe("English text.");
  });

  it("reads old records without params from their English text", () => {
    const old = ev({ kind: "attempt.after_photo", actor: "landlord", text: "Landlord added an after-photo for attempt 3. The AI pre-check passed." });
    expect(eventText(old, issue, "es", t)).toMatch(/^El dueño subió una foto de después para el intento 3\. Pasó la revisión de la foto\./);
    const step = ev({ kind: "string.step", text: "Filled in the problem." });
    expect(eventText(step, issue, "es", t)).toBe("Llenó el problema.");
  });

  it("falls back to English for anything it cannot rebuild", () => {
    expect(eventText(ev({ kind: "something.new", text: "Something new." }), issue, "es", t)).toBe("Something new.");
    expect(eventText(ev({ kind: "attempt.after_photo", text: "No number here." }), issue, "es", t)).toBe("No number here.");
  });
});

describe("precheckRows", () => {
  const base: PrecheckResult = { sameSpot: true, problemGone: false, reused: false, fresh: true, pass: false, reasons: [] };

  it("puts failed checks first with their labels", () => {
    const { rows, estimated } = precheckRows(base, "en");
    expect(rows.map((r) => r.label)).toEqual(["precheck.problemGone.fail", "precheck.sameSpot.ok", "precheck.notReused.ok", "precheck.fresh.ok"]);
    expect(estimated).toBe(false);
  });

  it("uses the model sentence in the reader's language, else English", () => {
    const p = { ...base, details: { problemGone: { en: "Water is still there.", es: "Sigue habiendo agua." } } };
    expect(precheckRows(p, "es").rows[0].detail).toBe("Sigue habiendo agua.");
    expect(precheckRows(p, "zh").rows[0].detail).toBe("Water is still there.");
  });

  it("parses the sentence out of old English reasons", () => {
    const p = { ...base, reasons: ["The problem still looks visible. The pipe is still loose.", "Same spot as the before photo. Same pipes."] };
    const rows = precheckRows(p, "es").rows;
    expect(rows[0].detail).toBe("The pipe is still loose.");
    expect(rows[1].detail).toBe("Same pipes.");
  });

  it("adds a retake hint to failed local checks and flags estimated results", () => {
    const p = { ...base, problemGone: true, reused: true, reasons: ["AI check unavailable, estimated"] };
    const { rows, estimated } = precheckRows(p, "en");
    expect(rows[0]).toMatchObject({ check: "notReused", ok: false, detailKey: "precheck.hint.notReused" });
    expect(estimated).toBe(true);
  });
});
