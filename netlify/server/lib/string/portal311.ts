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

export type Contact = { firstName?: string; lastName?: string; phone?: string; email?: string; ownerFirstName?: string; ownerLastName?: string; ownerPhone?: string; name?: string; ownerName?: string };
/** Heat complaints: which problem and when, as the portal's own English option text. */
export const HEAT_KINDS = ["No Heat", "No Hot Water", "No Heat and No Hot Water"] as const;
export const HEAT_TIMES = ["9 AM - 12 PM", "12 PM - 4 PM", "4 PM - 9 PM", "9 PM - 11 PM", "11 PM - 9 AM", "All the time"] as const;
export type PortalDetails = { category: Category; address: string; unit: string; description?: string; contact?: Contact; heatKind?: string; heatTime?: string; lang?: string };
export type Control = { id: string; label: string; kind: string; required: boolean; disclosure: boolean; value: string; options: string[]; tag?: string };
export type View = { url: string; heading: string; text: string; controls: Control[]; errors: string[] };
export interface PortalBrowser {
  observe(): Promise<View>;
  fill(id: string, value: string): Promise<boolean>;
  click(id: string): Promise<void>;
  pageText(): Promise<{ url: string; text: string }>;
  /** Type key by key (search boxes that listen for keystrokes). Optional: falls back to fill. */
  type?(id: string, value: string): Promise<boolean>;
  /** Visible items whose text starts with prefix, registered as clickable options. */
  suggest?(prefix: string): Promise<Control[]>;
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

type Key = "ownerFirst" | "ownerLast" | "ownerPhone" | "language" | "heatKind" | "heatTime" | "locationDetail" | "problem" | "problemDetail" | "address" | "unit" | "zip" | "borough" | "description" | "firstName" | "lastName" | "fullName" | "phone" | "email" | "location";

// Labels as the portal shows them (trailing "*" or "#" allowed). Order matters: first match wins.
const LABELS: [Key, RegExp][] = [
  ["ownerFirst", /^(building )?(owner|landlord) first name$/i],
  ["ownerLast", /^(building )?(owner|landlord) last name$/i],
  ["ownerPhone", /^(building )?(owner|landlord) (phone|telephone)( number)?$/i],
  ["language", /^(primary |preferred )?language$/i],
  ["heatTime", /^what time of day/i],
  ["locationDetail", /^location detail$/i],
  ["problemDetail", /^problem detail$/i],
  ["heatKind", /^additional details$/i],
  ["problem", /^problem$/i],
  ["unit", /^(apartment|apt\.?|unit)\s*(#|number|no\.?)?$/i],
  ["location", /^(location type|location|problem location)$/i],
  ["zip", /^(zip|postal)\s*(code)?$/i],
  ["borough", /^borough$/i],
  ["address", /^(building |street |incident )?address$/i],
  ["description", /^(complaint |problem )?(description|details)|^describe/i],
  ["firstName", /^(tenant |contact |your )?first name$/i],
  ["lastName", /^(tenant |contact |your )?last name$/i],
  ["fullName", /^(contact |full |your )?name$/i],
  ["phone", /^(tenant |contact |primary |mobile )?(phone|telephone)( number)?$/i],
  ["email", /^(tenant |contact )?e-?mail( address)?$/i],
];
const clean = (label: string) => label.replace(/[*:]+/g, " ").replace(/\s+/g, " ").trim();
export const keyFor = (label: string): Key | null => LABELS.find(([, re]) => re.test(clean(label)))?.[0] ?? null;

const HONEYPOT = /leave this field blank/i;
const SUBMIT = /^(submit|submit (complaint|request|service request)|file complaint|complete|complete and submit)$/i;
const NEXT = /^(next|continue|next step|review|review complaint)$/i;
const BLOCKED = /captcha|i'?m not a robot|verify (you are|your identity)|sign in to continue|log in to continue/i;

export function valuesFor(d: PortalDetails): Partial<Record<Key, string>> {
  // Explicit first and last names from the form; a single name field is split as a fallback.
  const c = d.contact ?? {};
  const [splitFirst, ...splitRest] = (c.name ?? "").trim().split(/\s+/);
  const [ownerSplitFirst, ...ownerSplitRest] = (c.ownerName ?? "").trim().split(/\s+/);
  const first = c.firstName?.trim() || splitFirst;
  const last = c.lastName?.trim() || splitRest.join(" ");
  const name = [first, last].filter(Boolean).join(" ");
  const ownerFirst = c.ownerFirstName?.trim() || ownerSplitFirst;
  const ownerLast = c.ownerLastName?.trim() || ownerSplitRest.join(" ");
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
    lastName: last || undefined,
    phone: d.contact?.phone?.trim() || undefined,
    email: d.contact?.email?.trim() || undefined,
    ownerFirst: ownerFirst || undefined,
    ownerLast: ownerLast || undefined,
    ownerPhone: d.contact?.ownerPhone?.trim() || undefined,
    language: "English", // the 311 form is filled in English only
    ...(d.category === "heat_hot_water" ? { problem: "Heat/Hot Water", problemDetail: "Apartment Only", heatKind: d.heatKind, heatTime: d.heatTime } : {}),
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v)) as Partial<Record<Key, string>>;
}

const FIELD_KINDS = ["text", "tel", "email", "textarea", "select", "radio", "checkbox", "number", "search"];
const HEADER = /^search( nyc311)?$/i;
const PICKER = /select-address|^(select |choose |find )?(an? )?address$/i;
const logOn = () => process.env.NYC311_LOG_FIELDS === "1";

/** Local verification only: field names, kinds, tags and options. Never values or address suggestions. */
function log(page: number, view: View) {
  if (!logOn()) return;
  console.log("[311] page", page, new URL(view.url).pathname, "|", view.heading.slice(0, 120));
  for (const c of view.controls) {
    if (c.kind === "a" && !PICKER.test(clean(c.label))) continue;
    console.log("[311]  ", c.kind, c.required ? "*" : " ", c.kind === "option" ? "<suggestion>" : JSON.stringify(c.label.slice(0, 80)), c.tag ?? "", "->", keyFor(c.label) ?? "-", c.options.length ? JSON.stringify(c.options.slice(0, 12)) : "");
  }
  if (view.errors.some((e) => e.trim())) console.log("[311]   errors:", view.errors.length);
}

const isFormControl = (c: Control) =>
  (FIELD_KINDS.includes(c.kind) && !HEADER.test(clean(c.label))) || NEXT.test(clean(c.label)) || PICKER.test(clean(c.label));

async function waitForForm(b: PortalBrowser, wait: (ms: number) => Promise<unknown>) {
  let view = await b.observe();
  for (let i = 0; i < 20 && !view.controls.some(isFormControl); i++) {
    await wait(1000);
    view = await b.observe();
  }
  return view;
}

/**
 * Open the portal's address picker, type the street address, and pick the
 * suggestion only when exactly one matches the house number and street.
 * Otherwise leave the typed search for the tenant to pick from.
 */
async function pickAddress(b: PortalBrowser, pickerId: string, address: string, wait: (ms: number) => Promise<unknown>, page: number) {
  const before = new Set((await b.observe()).controls.map((c) => c.kind + "|" + c.label));
  await b.click(pickerId);
  await wait(1500);
  let view = await b.observe();
  log(page + 0.1, view);
  const inputs = view.controls.filter((c) => ["text", "search"].includes(c.kind) && !HEADER.test(clean(c.label)) && !HONEYPOT.test(c.label) && !/apartment|apt|unit/i.test(c.label));
  const fresh = inputs.filter((c) => !before.has(c.kind + "|" + c.label));
  const box = (fresh.length ? fresh : inputs).find((c) => /address|street|search|location/i.test(c.label)) ?? (fresh.length === 1 ? fresh[0] : undefined);
  if (!box) return false;
  const street = address.split(",")[0].trim();
  if (!(await (b.type ?? b.fill).call(b, box.id, street))) return false;
  const [house, word] = street.toLowerCase().split(/\s+/);
  let options: Control[] = [];
  for (let i = 0; i < 8 && !options.length; i++) {
    await wait(1000);
    options = b.suggest ? await b.suggest(house) : (await b.observe()).controls.filter((c) => c.kind === "option");
  }
  if (logOn()) console.log("[311] suggestions:", options.length, options.map((o) => o.tag).join(" "));
  const match = options.filter((c) => c.label.toLowerCase().startsWith(house) && (!word || c.label.toLowerCase().includes(word)));
  if (match.length !== 1) return false;
  await b.click(match[0].id);
  await wait(1500);
  view = await b.observe();
  log(page + 0.3, view);
  const confirm = view.controls.filter((c) => /^(select|confirm|use this address|ok|done|save|select address)$/i.test(clean(c.label)));
  if (confirm.length === 1) {
    await b.click(confirm[0].id);
    await wait(1500);
  }
  return true;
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
    if (logOn()) console.log("[311] handoff:", reason);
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
  let addressDone = false;
  let last = "";
  const expanded = new Set<string>();
  await progress("portal");
  for (let page = 0; page < 12; page++) {
    // The form page renders its fields after load: wait for them instead of judging an empty page.
    const view = entered ? await waitForForm(b, wait) : await b.observe();
    log(page, view);
    if (!official(view.url)) return handoff("stuck");
    if (BLOCKED.test(view.text)) return handoff("verification");

    if (!entered) {
      const heat = d.category === "heat_hot_water";
      const entry = view.controls.filter((c) => (heat ? /heat or hot water problem affecting a single apartment/i : /report (an? )?(apartment maintenance|maintenance problem)/i).test(c.label));
      if (entry.length === 1) {
        await b.click(entry[0].id);
        entered = true;
        await wait(2000);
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
    // Dependent dropdowns (Location Detail) load their options after an earlier pick: re-read and fill again.
    let current = view;
    for (let pass = 0; pass < 3; pass++) {
      const before = filled;
      unknownRequired = false;
      for (const c of current.controls) {
        if (!FIELD_KINDS.includes(c.kind) || HEADER.test(clean(c.label))) continue;
        if (HONEYPOT.test(c.label)) continue;
        const key = keyFor(c.label);
        if (key === "location" && ["radio", "checkbox"].includes(c.kind)) continue;
        const empty = !c.value || (c.kind === "select" && /^select$/i.test(c.value.trim()));
        const value = key ? values[key] : undefined;
        if (!value && key !== "locationDetail") {
          // Empty dropdowns are required on this portal (its asterisk is not in the label text).
          if (empty && (c.required || c.kind === "select")) unknownRequired = true;
          // Radio options labelled "Apartment" pick the location type.
          if (!key && c.kind === "radio" && /^apartment$/i.test(clean(c.label))) filled += Number(await b.fill(c.id, "true"));
          continue;
        }
        if (!empty) continue; // never overwrite what the portal or tenant already has
        if (c.kind === "select") {
          const option = value
            ? c.options.find((o) => o.trim().toLowerCase() === value.toLowerCase()) ?? (key === "location" ? c.options.find((o) => /apartment|residential/i.test(o)) : undefined)
            : c.options.find((o) => /entire apartment|whole apartment|all rooms|throughout/i.test(o)) ?? c.options.find((o) => /apartment/i.test(o));
          if (!option) { if (c.options.some((o) => o.trim())) unknownRequired = true; continue; }
          if (await b.fill(c.id, option)) filled++;
          continue;
        }
        if (await b.fill(c.id, value!)) filled++;
        else if (key === "address") return handoff("address");
      }
      if (filled === before) break;
      await wait(1500);
      current = await b.observe();
      log(page + 0.4, current);
    }

    // The address is a picker button (label "Select-Address-Where-Section"): open it and search.
    const picker = !addressDone && view.controls.find((c) => PICKER.test(clean(c.label)) && ["button", "submit", "a"].includes(c.kind));
    if (picker && values.address) {
      addressDone = true;
      const picked = await pickAddress(b, picker.id, values.address, wait, page);
      if (picked) filled++;
      else {
        if (filled) await progress("page", { filled: String(filled) });
        return handoff("address");
      }
    }
    if (filled) await progress("page", { filled: String(filled) });

    const after = await b.observe();
    log(page + 0.5, after);
    if (after.controls.some((c) => c.kind === "option")) return handoff("address");
    if (after.controls.some((c) => SUBMIT.test(clean(c.label)))) return handoff("review");
    if (unknownRequired) return handoff("unknown_field");
    const next = after.controls.filter((c) => NEXT.test(clean(c.label)));
    if (next.length !== 1) return handoff("stuck");
    await b.click(next[0].id);
    await wait(2000);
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
          return (own||e.getAttribute('aria-label')||by||(['BUTTON','A'].includes(e.tagName)||['submit','button'].includes(e.type)||e.matches(SUG)?text(e):'')||field||e.placeholder||e.name||'').trim();};
        const SUG='[role=option],.pac-item,.ui-menu-item,.esri-search__suggestion-item,[class*=suggest] li,[class*=Suggest] li';const kind=e=>e.matches(SUG)?'option':e.tagName==='SELECT'?'select':e.tagName==='TEXTAREA'?'textarea':e.getAttribute('role')==='combobox'?'text':(e.type||e.tagName.toLowerCase());
        window.__la311=[...document.querySelectorAll('input:not([type=hidden]),select,textarea,button,a,[role=combobox],'+SUG)].filter(e=>visible(e)&&!e.disabled);
        return {url:location.href,heading:[...document.querySelectorAll('h1,h2,h3')].filter(visible).map(e=>e.innerText).join(' '),text:document.body.innerText.slice(0,20000),
          errors:[...document.querySelectorAll('[role=alert],.validation-summary-errors,.field-validation-error,.error')].filter(visible).map(e=>e.innerText),
          controls:window.__la311.map((e,i)=>({id:'c'+i,label:label(e),kind:kind(e),disclosure:e.getAttribute('data-toggle')==='collapse',
            required:e.required||e.getAttribute('aria-required')==='true'||/\\*\\s*$/.test(label(e)),value:(e.tagName==='SELECT'?(e.selectedOptions[0]?.text||'').trim():['checkbox','radio'].includes(e.type)?(e.checked?'on':''):e.value)||'',
            options:e.options?[...e.options].map(o=>o.text):[],tag:e.tagName.toLowerCase()+(e.type?':'+e.type:'')+(e.id?'#'+e.id.slice(0,40):e.name?'@'+e.name.slice(0,40):'')}))};`)) as View;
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
    async type(id, value) {
      const el = (await execute("const e=window.__la311?.[Number(arguments[0].slice(1))];if(e){e.focus();e.value='';}return e", [id])) as Record<string, string> | undefined;
      const ref = el?.["element-6066-11e4-a52e-4f735466cecf"];
      if (!ref) return false;
      await request(tab + "/element/" + encodeURIComponent(ref) + "/value", "POST", { text: value });
      return true;
    },
    async suggest(prefix) {
      // Leaf-most visible items starting with the house number; appended to __la311 so click() works.
      return ((await execute(`const p=arguments[0].toLowerCase();const all=[...document.querySelectorAll('body *')].filter(e=>e.getClientRects().length&&!['INPUT','TEXTAREA','SCRIPT','STYLE'].includes(e.tagName));
        const hits=all.filter(e=>{const t=(e.innerText||'').trim().toLowerCase();return t.startsWith(p)&&t.length<200;}).filter(e=>![...e.children].some(k=>(k.innerText||'').trim().toLowerCase().startsWith(p)));
        window.__la311=window.__la311||[];return hits.slice(0,10).map(e=>{window.__la311.push(e);return {id:'c'+(window.__la311.length-1),label:e.innerText.trim(),kind:'option',required:false,disclosure:false,value:'',options:[],tag:e.tagName.toLowerCase()+(e.className&&typeof e.className==='string'?'.'+e.className.trim().split(/\\s+/).slice(0,2).join('.'):'')+(e.getAttribute('role')?'['+e.getAttribute('role')+']':'')};});`, [prefix])) ?? []) as Control[];
    },
    async pageText() {
      return (await execute("return {url:location.href,text:document.body.innerText.slice(0,20000)}")) as { url: string; text: string };
    },
  };
}
