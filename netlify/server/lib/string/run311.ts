import type { NYC311Details } from '../../../../shared/contract.ts';
import { manualUrl, validateDetails } from './details311.ts';
import { openBrowser311, official, type Browser311, type Control } from './browser311.ts';
import { map311Fields, verify311Model, semanticKeys, type SemanticKey } from './gemini311.ts';
export type FilingResult = { state: 'submitted' | 'failed' | 'unknown' | 'demo'; confirmationNumber?: string; submittedAt?: string; error?: string; manualUrl: string };
export type FilingHooks = {
  consent?: boolean; demo?: boolean;
  beforeSubmit?: () => Promise<void>;
  progress?: (step: string) => Promise<void>;
  /** Test dependency injection. Never expose through an HTTP request. */
  verifyModel?: () => Promise<unknown>;
  browser?: (url: string) => Promise<Browser311>;
};
const labels: Record<SemanticKey, RegExp> = {
  address: /^(building |street )?address\s*\*?$/i,
  unit: /^(apartment|apt\.?|unit)( number)?\s*\*?$/i,
  borough: /^borough\s*\*?$/i, zip: /^(zip|postal)( code)?\s*\*?$/i,
  description: /^(complaint |problem )?(description|details)\s*\*?$/i,
  firstName: /^first name\s*\*?$/i, lastName: /^last name\s*\*?$/i,
  location: /^(location|location type|problem location)\s*\*?$/i,
  contactName: /^(contact |full )?name\s*\*?$/i,
  phone: /^(contact )?(phone|telephone)( number)?\s*\*?$/i,
  email: /^(contact )?e-?mail( address)?\s*\*?$/i,
  problem: /^(specific )?(problem|condition|complaint type)\s*\*?$/i,
};
export function fieldCandidates(control: Control): SemanticKey[] {
  return semanticKeys.filter(k => labels[k].test(control.label.trim()));
}
const normalized = (s: string) => s.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
export function confirmation(text: string) {
  return /(?:service request|confirmation)(?:\s+(?:number|no\.?|id))?\s*[:#]?\s*((?:311-)?\d{8,14})\b/i.exec(text)?.[1];
}
export async function file311(raw: NYC311Details, hooks: FilingHooks = {}): Promise<FilingResult> {
  const fallback = manualUrl(raw?.category);
  const result = (state: FilingResult['state'], error?: string): FilingResult => ({ state, manualUrl: fallback, ...(error ? { error } : {}) });
  if (hooks.consent !== true) return result('failed', 'Resident authorization is required.');
  let details: NYC311Details;
  try { details = validateDetails(raw); } catch { return result('failed', 'Complete and review the required complaint information.'); }
  if (hooks.demo || process.env.MOCK_STRING === '1') return result('demo');
  if (process.env.ENABLE_NYC311_FILING !== '1') return result('failed', 'Live filing is disabled. Use the official manual filing link.');
  let browser: Browser311 | undefined;
  let dispatched = false;
  try {
    await (hooks.verifyModel || verify311Model)();
    const names = details.contactName.split(/\s+/);
    const values = { ...details, firstName: names[0], lastName: names.slice(1).join(" "), location: "Apartment" };
    browser = await (hooks.browser || openBrowser311)(fallback);
    await hooks.progress?.('Preparing the official complaint form.');
    const deadline = Date.now() + 180000;
    const supplied = new Set<SemanticKey>();
    let entered = false;
    const expanded = new Set<string>();
    for (let page = 0; page < 30 && Date.now() < deadline; page++) {
      const view = await browser.observe();
      if (!official(view.url)) throw Error('Official portal authentication required.');
      if (/captcha|verify (you are|your identity)|sign in to|log in to/i.test(view.text)) throw Error('The portal requires human verification or authentication.');
      if (view.errors.some(e => e.trim())) throw Error('The portal requires additional or corrected information.');
      const final = view.controls.filter(c => /^(submit|submit (complaint|request|service request)|file complaint)\s*$/i.test(c.label.trim()));
      if (final.length) {
        // Every resident-approved value must be visible on the official review.
        // Fail closed if the portal hides, changes, or omits a material value.
        const review = normalized(view.text);
        const keys = (['address','unit','borough','zip','description','phone','email','problem'] as SemanticKey[]).filter(k => values[k].trim());
        const nameMatches = review.includes(normalized(details.contactName)) && (supplied.has('contactName') || (supplied.has('firstName') && supplied.has('lastName')));
        if (!nameMatches || !/review/i.test(view.heading) || keys.some(k => !supplied.has(k) || !review.includes(normalized(values[k])))) throw Error('The portal review does not match all approved information. Please file manually.');
        if (final.length !== 1) throw Error('The final submission control is ambiguous.');
        await hooks.beforeSubmit?.();
        dispatched = true; // Persisted boundary must precede the single click.
        await browser.click(final[0].id);
        for (let poll = 0; poll < 10; poll++) {
          const receipt = await browser.observe();
          if (!official(receipt.url)) throw Error('Confirmation unavailable.');
          const number = confirmation(receipt.text);
          if (number && /(?:successfully|submitted|received|thank you)/i.test(receipt.text)) return { ...result('submitted'), confirmationNumber: number, submittedAt: new Date().toISOString() };
          await new Promise(resolve => setTimeout(resolve, 500));
        }
        return result('unknown', 'Submission may have completed. Check NYC 311 before filing again.');
      }
      if (!entered) {
        const pattern = details.category === 'heat_hot_water' ? /report a heat or hot water problem affecting a single apartment/i : /report (an? )?(apartment maintenance|maintenance problem)/i;
        const entry = view.controls.filter(c => pattern.test(c.label));
        if (entry.length !== 1) {
          const section = view.controls.find(c => c.disclosure && !expanded.has(c.label) && (details.category === 'heat_hot_water'
            ? /^heat or hot water complaint apartment$/i.test(c.label.trim())
            : /^apartment maintenance complaint$/i.test(c.label.trim())));
          if (!section) throw Error('The official complaint entry could not be identified.');
          expanded.add(section.label);
          await browser.click(section.id);
          await new Promise(resolve => setTimeout(resolve, 350));
          continue;
        }
        await browser.click(entry[0].id);
        entered = true;
        continue;
      }
      const fields = view.controls.filter(c => ['text','tel','email','select','radio','checkbox','textarea','number'].includes(c.kind));
      const ambiguous = fields.filter(c => fieldCandidates(c).length > 1);
      const mappings = ambiguous.length ? await map311Fields(ambiguous.map(c => ({ id: c.id, kind: c.kind, candidates: fieldCandidates(c), options: c.options.map(o => o.id) }))) : [];
      for (const c of fields) {
        const candidates = fieldCandidates(c);
        const key = candidates.length === 1 ? candidates[0] : mappings.find(m => m.control === c.id)?.key;
        if (!key && ['radio','checkbox'].includes(c.kind) && normalized(c.label) === 'apartment') { await browser.fill(c.id, 'true'); supplied.add('location'); continue; }
        if (!key) { if (c.required) throw Error('The portal requires additional information.'); continue; }
        const value = values[key];
        if (!value) { if (c.required) throw Error('Required information is missing.'); continue; }
        if (['checkbox','radio'].includes(c.kind)) {
          if (normalized(c.label) !== normalized(value)) throw Error('A portal choice requires resident review.');
          await browser.fill(c.id, 'true'); supplied.add(key); continue;
        }
        if (c.kind === 'select' && !c.options.some(o => normalized(o.label) === normalized(value))) throw Error('The portal requires a different problem or address selection.');
        await browser.fill(c.id, value);
        supplied.add(key);
      }
      // Refresh after field events because address suggestions may have appeared.
      let updated = await browser.observe();
      const suggestions = updated.controls.filter(c => c.kind === 'option');
      if (suggestions.length) {
        const exact = suggestions.filter(c => normalized(c.label) === normalized(details.address));
        if (exact.length !== 1) throw Error('The address suggestion differs from the approved address.');
        await browser.click(exact[0].id);
        updated = await browser.observe();
      }
      if (!official(updated.url)) throw Error('Official portal navigation required.');
      const next = updated.controls.filter(c => /^(next|continue|review|review complaint)\s*$/i.test(c.label.trim()));
      if (next.length !== 1) throw Error('The portal requires additional information or an address selection.');
      await browser.click(next[0].id);
    }
    throw Error('Portal preparation timed out.');
  } catch {
    return result(dispatched ? 'unknown' : 'failed', dispatched ? 'Submission may have completed. Check NYC 311 before filing again.' : 'Automatic filing could not complete. Use the official manual filing link.');
  } finally { await browser?.close().catch(() => {}); }
}
