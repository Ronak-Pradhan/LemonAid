import { setTimeout as delay } from "node:timers/promises";
import type { Category } from "../../../../shared/contract.ts";

/*
  Real NYC311 portal prefill (ENABLE_NYC311_PORTAL=1).

  String opens the official complaint form in a live browser and fills every
  field LemonAid already knows, page by page. It never presses Submit. As soon
  as it reaches the final page, or meets anything it cannot fill with
  certainty (an unknown required field, an address picker, a CAPTCHA, a
  validation error), it stops and hands the same live view to the tenant, who
  checks the form and presses Submit themselves.

  Contact details are passed straight to the browser and never logged,
  stored or sent to a model.
*/

export type Contact = { name?: string; phone?: string; email?: string };
export type PortalDetails = { category: Category; address: string; unit: string; description?: string; contact?: Contact };
export type Control = { id: string; label: string; kind: string; required: boolean; disclosure: boolean; value: string; options: string[] };
export type View = { url: string; heading: string; text: string; controls: Control[]; errors: string[] };
export interface PortalBrowser {
  observe(): Promise<View>;
  fill(id: string, value: string): Promise<boolean>;
  click(id: string): Promise<void>;
  pageText(): Promise<{ url: string; text: string }>;
}
/** Why String handed over; the screen localizes it. */
export type HandoffReason = "review" | "unknown_field" | "address" | "verification" | "validation" | "stuck";
export type PortalProgress = (step: "portal" | "page" | "handoff" | "filed", params?: Record<string, string>) => Promise<void>;

export const portalUrl = (category: Category) =>
  "https://portal.311.nyc.gov/article/?kanumber=" + (category === "heat_hot_water" ? "KA-01036" : "KA-01074");
export const official = (url: string) => {
  try {
    return new URL(url).origin === "https://portal.311.nyc.gov";
  } catch {
    return false;
  }
};

type Key = "address" | "unit" | "zip" | "borough" | "description" | "firstName" | "lastName" | "fullName" | "phone" | "email" | "location";

// Labels as the portal shows them (trailing "*" or "#" allowed). Order matters: first match wins.
const LABELS: [Key, RegExp][] = [
  ["unit", /^(apartment|apt\.?|unit)\s*(#|number|no\.?)?$/i],
  ["location", /^(location type|location|problem location)$/i],
  ["zip", /^(zip|postal)\s*(code)?$/i],
  ["borough", /^borough$/i],
  ["address", /^(building |street |incident )?address$/i],
  ["description", /^(complaint |problem )?(description|details)|^describe/i],
  ["firstName", /^first name$/i],
  ["lastName", /^last name$/i],
  ["fullName", /^(contact |full |your )?name$/i],
  ["phone", /^(contact |primary |mobile )?(phone|telephone)( number)?$/i],
  ["email", /^(contact )?e-?mail( address)?$/i],
];
const clean = (label: string) => label.replace(/[*:]+/g, " ").replace(/\s+/g, " ").trim();
export const keyFor = (label: string): Key | null => LABELS.find(([, re]) => re.test(clean(label)))?.[0] ?? null;

const HONEYPOT = /leave this field blank/i;
const SUBMIT = /^(submit|submit (complaint|request|service request)|file complaint|complete)$/i;
const NEXT = /^(next|continue|next step|review|review complaint)$/i;
const BLOCKED = /captcha|i'?m not a robot|verify (you are|your identity)|sign in to continue|log in to continue/i;

export function valuesFor(d: PortalDetails): Partial<Record<Key, string>> {
  const name = (d.contact?.name ?? "").trim();
  const [first, ...rest] = name.split(/\s+/);
  const zip = /\b(1[01]\d{3})\b/.exec(d.address)?.[1];
  const borough = /\b(Manhattan|Brooklyn|Queens|Bronx|Staten Island)\b/i.exec(d.address)?.[1];
  const out: Partial<Record<Key, string>> = {
    address: d.address.replace(/,?\s*(apt|apartment|unit|#)\s*\S+$/i, "").trim(),
    unit: d.unit.trim(),
    location: "Apartment",
    description: d.description?.trim(),
    zip,
    borough,
    fullName: name || undefined,
    firstName: first || undefined,
    lastName: rest.join(" ") || undefined,
    phone: d.contact?.phone?.trim() || undefined,
    email: d.contact?.email?.trim() || undefined,
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v)) as Partial<Record<Key, string>>;
}

/**
 * Drive the official form as far as LemonAid's data allows, then hand over.
 * Returns once the tenant has submitted (a confirmation number appears) or the
 * handoff window ends. Never clicks a submit control.
 */
export async function prefill311(b: PortalBrowser, d: PortalDetails, progress: PortalProgress, opts: { handoffMs?: number; wait?: (ms: number) => Promise<unknown> } = {}) {
  const wait = opts.wait ?? ((ms: number) => delay(ms));
  const values = valuesFor(d);
  const handoff = async (reason: HandoffReason) => {
    await progress("handoff", { reason });
    // Watch, read-only, for the tenant's own submission.
    const until = Date.now() + (opts.handoffMs ?? 7 * 60_000);
    while (Date.now() < until) {
      await wait(3000);
      const page = await b.pageText().catch(() => null);
      if (!page || !official(page.url)) return reason;
      const number = /(?:service request|confirmation)(?:\s+(?:number|no\.?|#))?(?:\s+is)?\s*[:#]?\s*((?:311-)?\d{8,14})/i.exec(page.text)?.[1];
      if (number) {
        await progress("filed", { confirmation: number });
        return "filed" as const;
      }
    }
    return reason;
  };

  let entered = false;
  let last = "";
  const expanded = new Set<string>();
  await progress("portal");
  for (let page = 0; page < 12; page++) {
    const view = await b.observe();
    if (!official(view.url)) return handoff("stuck");
    if (BLOCKED.test(view.text)) return handoff("verification");

    if (!entered) {
      const heat = d.category === "heat_hot_water";
      const entry = view.controls.filter((c) => (heat ? /heat or hot water problem affecting a single apartment/i : /report (an? )?(apartment maintenance|maintenance problem)/i).test(c.label));
      if (entry.length === 1) {
        await b.click(entry[0].id);
        entered = true;
        await wait(1500);
        continue;
      }
      const section = view.controls.find((c) => c.disclosure && !expanded.has(c.label) && (heat ? /heat or hot water complaint apartment/i : /apartment maintenance/i).test(c.label));
      if (!section) return handoff("stuck");
      expanded.add(section.label);
      await b.click(section.id);
      await wait(500);
      continue;
    }

    if (view.controls.some((c) => SUBMIT.test(clean(c.label)))) return handoff("review");
    if (view.errors.some((e) => e.trim())) return handoff("validation");
    const sig = view.url + "|" + view.heading + "|" + view.controls.map((c) => c.label).join(",");
    if (sig === last) return handoff("stuck");
    last = sig;

    let filled = 0;
    let unknownRequired = false;
    for (const c of view.controls) {
      if (!["text", "tel", "email", "textarea", "select", "radio", "checkbox", "number", "search"].includes(c.kind)) continue;
      if (HONEYPOT.test(c.label)) continue;
      const key = keyFor(c.label);
      if (key === "location" && ["radio", "checkbox"].includes(c.kind)) continue;
      const value = key ? values[key] : undefined;
      if (!value) {
        if (c.required && !c.value) unknownRequired = true;
        // Radio options labelled "Apartment" pick the location type.
        if (!key && c.kind === "radio" && /^apartment$/i.test(clean(c.label))) filled += Number(await b.fill(c.id, "true"));
        continue;
      }
      if (c.value) continue; // never overwrite what the portal or tenant already has
      if (c.kind === "select" && !c.options.some((o) => o.trim().toLowerCase() === value.toLowerCase())) {
        unknownRequired ||= c.required;
        continue;
      }
      if (await b.fill(c.id, value)) filled++;
      else if (key === "address") return handoff("address");
    }
    if (filled) await progress("page", { filled: String(filled) });

    // An address picker shows suggestions after typing; the tenant picks one.
    const after = await b.observe();
    if (after.controls.some((c) => c.kind === "option")) return handoff("address");
    if (after.controls.some((c) => SUBMIT.test(clean(c.label)))) return handoff("review");
    if (unknownRequired) return handoff("unknown_field");
    const next = after.controls.filter((c) => NEXT.test(clean(c.label)));
    if (next.length !== 1) return handoff("stuck");
    await b.click(next[0].id);
    await wait(1500);
  }
  return handoff("stuck");
}

/** WebDriver adapter over a String Browser session tab (execute/sync and element click). */
export function webdriverBrowser(tab: string, request: (url: string, method: string, body?: unknown) => Promise<{ value?: unknown } | null>): PortalBrowser {
  const execute = async (script: string, args: unknown[] = []) => (await request(tab + "/execute/sync", "POST", { script, args }))?.value;
  return {
    async observe() {
      return (await execute(`
        const visible=e=>!!e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
        const text=e=>(e.innerText||e.value||'').trim();
        const label=e=>{const own=[...(e.labels||[])].map(l=>l.innerText).join(' ');
          const by=(e.getAttribute('aria-labelledby')||'').split(' ').map(id=>document.getElementById(id)?.innerText||'').join(' ').trim();
          const field=e.closest('.form-group,.control,td,div')?.querySelector('label')?.innerText||'';
          return (own||e.getAttribute('aria-label')||by||(['BUTTON','A'].includes(e.tagName)||['submit','button'].includes(e.type)?text(e):'')||field||e.placeholder||e.name||'').trim();};
        const kind=e=>e.getAttribute('role')==='option'?'option':e.tagName==='SELECT'?'select':e.tagName==='TEXTAREA'?'textarea':e.getAttribute('role')==='combobox'?'text':(e.type||e.tagName.toLowerCase());
        window.__la311=[...document.querySelectorAll('input:not([type=hidden]),select,textarea,button,a,[role=option],[role=combobox]')].filter(e=>visible(e)&&!e.disabled);
        return {url:location.href,heading:[...document.querySelectorAll('h1,h2,h3')].filter(visible).map(e=>e.innerText).join(' '),text:document.body.innerText.slice(0,20000),
          errors:[...document.querySelectorAll('[role=alert],.validation-summary-errors,.field-validation-error,.error')].filter(visible).map(e=>e.innerText),
          controls:window.__la311.map((e,i)=>({id:'c'+i,label:label(e),kind:kind(e),disclosure:e.getAttribute('data-toggle')==='collapse',
            required:e.required||e.getAttribute('aria-required')==='true'||/\\*\\s*$/.test(label(e)),value:(['checkbox','radio'].includes(e.type)?(e.checked?'on':''):e.value)||'',
            options:e.options?[...e.options].map(o=>o.text):[]}))};`)) as View;
    },
    async fill(id, value) {
      return (await execute(`const e=window.__la311?.[Number(arguments[0].slice(1))];if(!e||!e.getClientRects().length||e.disabled)return false;
        if(e.tagName==='SELECT'){const o=[...e.options].find(o=>o.text.trim().toLowerCase()===arguments[1].trim().toLowerCase());if(!o)return false;e.value=o.value;}
        else if(['checkbox','radio'].includes(e.type)){e.click();}
        else{const p=e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;e.focus();Object.getOwnPropertyDescriptor(p,'value').set.call(e,arguments[1]);}
        e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));e.blur?.();return true;`, [id, value])) === true;
    },
    async click(id) {
      if (!/^c\d+$/.test(id)) throw Error("Invalid control.");
      const el = (await execute("return window.__la311?.[Number(arguments[0].slice(1))]", [id])) as Record<string, string> | undefined;
      const ref = el?.["element-6066-11e4-a52e-4f735466cecf"];
      if (!ref) throw Error("Portal control changed.");
      await request(tab + "/element/" + encodeURIComponent(ref) + "/click", "POST", {});
    },
    async pageText() {
      return (await execute("return {url:location.href,text:document.body.innerText.slice(0,20000)}")) as { url: string; text: string };
    },
  };
}
