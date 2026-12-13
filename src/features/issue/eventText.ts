import type { IssueEvent, PublicIssue } from "@shared/contract";
import { stepOfEvent } from "../escalate/runState.ts";
import { evText } from "./eventStrings.ts";

/*
  Timeline lines in the reader's language. The server writes each event as plain
  English `text` plus a stable `kind` and `params` (attempt number, pass, failed
  checks, item, step). English shows the server text as is; other languages are
  built here from kind + params with the templates in eventStrings.ts. Anything
  we cannot rebuild (an unknown kind, an old record without params) falls back to
  the English text.
*/

type Tr = (key: string) => string;
type Params = NonNullable<IssueEvent["params"]>;

const FAILED_CHECKS = new Set(["sameSpot", "problemGone", "notReused", "fresh"]);
const ITEMS = new Set(["space_heater", "leak_tray"]);
/** Old records only carry the English label inside the text. */
const ITEM_BY_LABEL: Record<string, string> = { "a space heater": "space_heater", "a leak tray": "leak_tray" };

/** Attempt number from params, else from the English text ("attempt 2"). */
function num(p: Params, key: string, text: string, nth = 0): number | null {
  const v = p[key];
  if (typeof v === "number") return v;
  const all = [...text.matchAll(/attempt (\d+)/gi)].map((m) => Number(m[1]));
  return all[nth] ?? null;
}

function problemOf(issue: PublicIssue, lang: string, t: Tr): string {
  const first = issue.detected[0];
  // The resident's own label, unless it is just the English one (untranslated data).
  if (first?.label && issue.lang === lang && first.label !== first.label_en) return first.label;
  return t(`cat.${issue.category}`).toLowerCase();
}

function localized(e: IssueEvent, issue: PublicIssue, lang: string, t: Tr): string | null {
  const p: Params = e.params ?? {};
  const tx = (key: string, vars?: Record<string, string | number>) => evText(lang, key, vars);
  switch (e.kind) {
    case "created": {
      const unit = typeof p.unit === "string" ? p.unit : issue.unit;
      return tx("ev.created", { unit, problem: problemOf(issue, lang, t) });
    }
    case "notice.sent":
      return tx("ev.notice");
    case "claimed":
      return tx("ev.claimed", { n: num(p, "n", e.text) ?? 1 });
    case "attempt.opened": {
      const n = num(p, "n", e.text);
      return n === null ? null : tx("ev.opened", { n });
    }
    case "attempt.after_photo": {
      const n = num(p, "n", e.text);
      if (n === null) return null;
      const pass = typeof p.pass === "boolean" ? p.pass : !/did not pass|rejected/i.test(e.text);
      const est = p.estimated === true || /estimated/i.test(e.text) ? tx("ev.estimated") : "";
      const who = tx(`ev.who.${["tenant", "landlord", "pro"].includes(e.actor) ? e.actor : "system"}`);
      if (pass) return tx("ev.photo.pass", { who, n, est });
      const why = typeof p.failed === "string" ? p.failed.split(",").filter((c) => FAILED_CHECKS.has(c)).map((c) => tx(`ev.failed.${c}`)) : [];
      return why.length ? tx("ev.photo.failWhy", { who, n, est, why: why.join(tx("ev.sep")) }) : tx("ev.photo.fail", { who, n, est });
    }
    case "attempt.still_leaking": {
      const n = num(p, "n", e.text);
      const next = num(p, "next", e.text, 1) ?? (n === null ? null : n + 1);
      if (n === null || next === null) return null;
      return tx("ev.stillLeaking", { n, next });
    }
    case "attempt.confirmed": {
      const n = num(p, "n", e.text);
      if (n === null) return null;
      const unit = typeof p.unit === "string" ? p.unit : issue.verifiedResident?.unit;
      const verified = p.verified === true || (!e.params && /verified resident/i.test(e.text));
      return verified && unit ? tx("ev.confirmed.verified", { unit, n }) : tx("ev.confirmed", { n });
    }
    case "attempt.not_disputed": {
      const n = num(p, "n", e.text);
      if (n === null) return null;
      const heat = typeof p.heat === "boolean" ? p.heat : /55F/.test(e.text);
      return tx(heat ? "ev.notDisputed.heat" : "ev.notDisputed", { n });
    }
    case "pro.booked": {
      let name = typeof p.name === "string" ? p.name : "";
      let license = typeof p.license === "string" ? p.license : "";
      if (!e.params) {
        const m = /\(prototype\): (.+?)(?:, license (.+))?\.$/.exec(e.text);
        name = m?.[1] ?? "";
        license = m?.[2] ?? "";
      }
      if (!name) return tx("ev.proBooked");
      return license ? tx("ev.proBooked.license", { name, license }) : tx("ev.proBooked.name", { name });
    }
    // Bilt P4 (pay on proof) and P6 (agent-filed records).
    case "pay.held":
      return "El dueño retiene con Bilt el pago al técnico hasta que el residente confirme el arreglo (prototipo, no se mueve dinero).";
    case "pay.kept": {
      const n = num(p, "n", e.text);
      return n === null ? null : `El residente dice que sigue mal, así que Bilt mantiene el pago retenido para el intento ${n}.`;
    }
    case "pay.released":
      return p.how === "not_disputed"
        ? "Pasaron 72 horas sin disputa. Bilt liberó el pago retenido al técnico (prototipo, no se movió dinero)."
        : "El residente confirmó el arreglo. Bilt liberó el pago retenido al técnico (prototipo, no se movió dinero).";
    case "pay.voided":
      return "Bilt anuló el pago retenido. No se movió dinero.";
    case "pro.booking_cancelled":
      return "El dueño canceló la reserva del técnico.";
    case "before_photo.added":
      return "El residente agregó una foto del problema.";
    case "stopgap.sent":
    case "stopgap.paid": {
      const key = typeof p.item === "string" ? p.item : Object.entries(ITEM_BY_LABEL).find(([label]) => e.text.includes(label))?.[1];
      if (!key || !ITEMS.has(key)) return null;
      const item = tx(`ev.item.${key}`);
      return tx(e.kind === "stopgap.sent" ? "ev.stopgapSent" : "ev.stopgapPaid", { item });
    }
    case "string.filing": {
      const state = p.state;
      return typeof state === "string" && ["ready", "submitting", "submitted", "failed", "unknown", "demo"].includes(state) ? tx(`ev.filing.${state}`) : null;
    }
    case "string.started":
    case "string.step":
    case "string.failed": {
      if (e.kind === "string.started") {
        const replay = typeof p.replay === "boolean" ? p.replay : /replay/i.test(e.text);
        return tx(replay ? "ev.stringReplay" : "ev.stringLive");
      }
      const step = stepOfEvent(e);
      return step ? tx(`ev.step.${step}`) : null;
    }
    default:
      return null;
  }
}

/** The timeline line for `e` in `lang`. English is the server text; other languages are rebuilt from kind + params. */
export function eventText(e: IssueEvent, issue: PublicIssue, lang: string, t: Tr): string {
  if (lang === "en") return e.text;
  return localized(e, issue, lang, t) ?? e.text;
}
