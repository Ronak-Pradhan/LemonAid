import { useCallback } from "react";
import { useLang } from "../../lib/i18n.tsx";

/*
  Proof package strings (T17), English and Spanish. Only the screen around the
  document is translated: the document itself stays in English because it is
  what the resident hands to HPD, a court or a lawyer. Lookups fall back to the
  shared dictionary and then to English.
*/
type Dict = Record<string, string>;

const en: Dict = {
  "proof.link": "Proof package",
  "proof.link.hint": "Print-ready record of every attempt, for HPD or a court",
  "proof.back": "Back to the repair record",
  "proof.print": "Print or save as PDF",
  "proof.loading": "Building the proof package",
  "proof.notFound": "We could not open this proof package",
  "proof.notFound.body": "Check the link. It is the repair record link with /proof at the end.",
  "proof.englishNote": "",
};

const es: Dict = {
  "proof.link": "Paquete de pruebas",
  "proof.link.hint": "Registro listo para imprimir con cada intento, para HPD o un tribunal",
  "proof.back": "Volver al registro de la reparación",
  "proof.print": "Imprimir o guardar como PDF",
  "proof.loading": "Preparando el paquete de pruebas",
  "proof.notFound": "No pudimos abrir este paquete de pruebas",
  "proof.notFound.body": "Revise el enlace. Es el enlace del registro de la reparación con /proof al final.",
  "proof.englishNote": "El documento está en inglés para que pueda entregarlo a HPD, a un tribunal o a un abogado.",
};

const dicts: Record<string, Dict> = { en, es };

export function useProofT() {
  const { lang, t } = useLang();
  const tp = useCallback((key: string) => dicts[lang]?.[key] ?? en[key] ?? t(key), [lang, t]);
  return { lang, t: tp };
}
