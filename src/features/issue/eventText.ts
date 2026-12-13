import type { IssueEvent, Party, PublicIssue } from "@shared/contract";
import { stepOfEvent } from "../escalate/runState.ts";

/*
  Timeline lines in the reader's language. The server writes each event as plain
  English `text` plus a stable `kind` and `params` (attempt number, pass, failed
  checks, item, step). English shows the server text as is; other languages are
  built here from kind + params. Anything we cannot rebuild (an unknown kind, an
  old record without params) falls back to the English text.
*/

type Tr = (key: string) => string;
type Params = NonNullable<IssueEvent["params"]>;

const WHO: Record<Party | "system", string> = { tenant: "El residente", landlord: "El dueño", pro: "El técnico", system: "LemonAid" };

const FAILED_CHECK: Record<string, string> = {
  sameSpot: "no muestra el mismo lugar que la foto de antes",
  problemGone: "el problema sigue visible",
  notReused: "esta foto ya se usó antes",
  fresh: "no se tomó en los últimos 10 minutos",
};

const ITEM: Record<string, string> = { space_heater: "un calentador", leak_tray: "una bandeja para goteras" };
/** Old records only carry the English label inside the text. */
const ITEM_BY_LABEL: Record<string, string> = { "a space heater": "space_heater", "a leak tray": "leak_tray" };

const STEP: Record<string, string> = {
  started: "String abrió su navegador.",
  open: "Abrió el formulario de práctica.",
  problem: "Llenó el problema.",
  location: "Eligió apartamento como lugar.",
  address: "Llenó la dirección del edificio.",
  apartment: "Llenó el número de apartamento.",
  contact: "Te pasó los datos de contacto a ti.",
  review: "Se detuvo en Revisar. No se presentó nada.",
  failed: "La sesión se interrumpió antes de Revisar.",
};

const ESTIMATED = " (estimado: la revisión con IA no estaba disponible)";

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

function spanish(e: IssueEvent, issue: PublicIssue, t: Tr): string | null {
  const p: Params = e.params ?? {};
  switch (e.kind) {
    case "created": {
      const unit = typeof p.unit === "string" ? p.unit : issue.unit;
      return `El residente abrió un registro de reparación para el apto. ${unit}: ${problemOf(issue, "es", t)}.`;
    }
    case "notice.sent":
      return "El residente envió la carta de reparación al dueño. El reloj de la reparación empieza ahora.";
    case "claimed": {
      const n = num(p, "n", e.text) ?? 1;
      return `El dueño aceptó la reparación. Empezó el intento ${n}.`;
    }
    case "attempt.opened": {
      const n = num(p, "n", e.text);
      return n === null ? null : `Empezó el intento ${n}.`;
    }
    case "attempt.after_photo": {
      const n = num(p, "n", e.text);
      if (n === null) return null;
      const pass = typeof p.pass === "boolean" ? p.pass : !/did not pass|rejected/i.test(e.text);
      const est = p.estimated === true || /estimated/i.test(e.text) ? ESTIMATED : "";
      const who = WHO[e.actor] ?? WHO.system;
      if (pass) {
        return `${who} subió una foto de después para el intento ${n}. Pasó la revisión de la foto${est}. Arreglado, falta el residente: tiene 72 horas para decir que sigue mal.`;
      }
      const why = typeof p.failed === "string" ? p.failed.split(",").map((c) => FAILED_CHECK[c]).filter(Boolean) : [];
      return `${who} subió una foto de después para el intento ${n}. No pasó la revisión de la foto${est}${why.length ? `: ${why.join("; ")}` : ""}.`;
    }
    case "attempt.still_leaking": {
      const n = num(p, "n", e.text);
      const next = num(p, "next", e.text, 1) ?? (n === null ? null : n + 1);
      if (n === null || next === null) return null;
      return `El residente dice que el problema sigue después del intento ${n}. Empezó el intento ${next}.`;
    }
    case "attempt.confirmed": {
      const n = num(p, "n", e.text);
      if (n === null) return null;
      const unit = typeof p.unit === "string" ? p.unit : issue.verifiedResident?.unit;
      const verified = p.verified === true || (!e.params && /verified resident/i.test(e.text));
      return verified && unit
        ? `Confirmado por el residente verificado del apto. ${unit} (contrato en Bilt). Intento ${n} arreglado.`
        : `Confirmado por el residente. Intento ${n} arreglado.`;
    }
    case "attempt.not_disputed": {
      const n = num(p, "n", e.text);
      if (n === null) return null;
      const heat = typeof p.heat === "boolean" ? p.heat : /55F/.test(e.text);
      const lead = heat ? "Pasaron 72 horas y al menos una noche a 55 °F o menos sin disputa." : "Pasaron 72 horas sin disputa.";
      return `${lead} El intento ${n} se cerró sin disputa. El residente no lo confirmó.`;
    }
    case "pro.booked": {
      let name = typeof p.name === "string" ? p.name : "";
      let license = typeof p.license === "string" ? p.license : "";
      if (!e.params) {
        const m = /\(prototype\): (.+?)(?:, license (.+))?\.$/.exec(e.text);
        name = m?.[1] ?? "";
        license = m?.[2] ?? "";
      }
      const who = name ? `: ${name}${license ? `, licencia ${license}` : ""}` : "";
      return `El dueño reservó un técnico por Bilt (prototipo)${who}.`;
    }
    case "stopgap.sent":
    case "stopgap.paid": {
      const key = typeof p.item === "string" ? p.item : Object.entries(ITEM_BY_LABEL).find(([label]) => e.text.includes(label))?.[1];
      const item = key ? ITEM[key] : undefined;
      if (!item) return null;
      return e.kind === "stopgap.sent"
        ? `El dueño envió ${item} por Bilt Checkout. Esperando que se confirme el pago.`
        : `Bilt Checkout confirmó el pago de ${item}.`;
    }
    case "string.started":
    case "string.step":
    case "string.failed": {
      if (e.kind === "string.started") {
        const replay = typeof p.replay === "boolean" ? p.replay : /replay/i.test(e.text);
        return replay ? "String empezó la repetición de demostración." : "String empezó la sesión de práctica en vivo.";
      }
      const step = stepOfEvent(e);
      return step ? STEP[step] : null;
    }
    default:
      return null;
  }
}

/** The timeline line for `e` in `lang`. English (and any language without a template) is the server text. */
export function eventText(e: IssueEvent, issue: PublicIssue, lang: string, t: Tr): string {
  if (lang === "es") return spanish(e, issue, t) ?? e.text;
  return e.text;
}
