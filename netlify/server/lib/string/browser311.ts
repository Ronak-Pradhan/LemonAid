export type Control = { id: string; label: string; kind: string; required: boolean; disclosure?: boolean; value: string; options: {id: string; label: string}[] };
export type Observation = { url: string; heading: string; text: string; controls: Control[]; errors: string[] };
export interface Browser311 { observe(): Promise<Observation>; fill(id: string, value: string): Promise<void>; click(id: string): Promise<void>; close(): Promise<void> }
const sessions = 'https://browser.usestring.ai/v1/sessions';
export function official(url: string) { try { const u = new URL(url); return u.origin === 'https://portal.311.nyc.gov'; } catch { return false; } }
async function request(url: string, method: string, body?: unknown, headers = {}) {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json', ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw Error('Browser operation failed.');
  const data = r.status === 204 ? {} : await r.json();
  if (data.value?.error) throw Error('Browser operation failed.');
  return data;
}
export async function openBrowser311(url: string): Promise<Browser311> {
  if (!official(url) || !process.env.STRING_API_KEY) throw Error('String configuration unavailable.');
  const headers = { Authorization: 'Bearer ' + process.env.STRING_API_KEY };
  const session = await request(sessions, 'POST', { takeover: false, record: false, timeout: '8m' }, headers);
  const close = async () => { await request(sessions + '/' + encodeURIComponent(session.id), 'DELETE', undefined, headers); };
  try {
    const driver = new URL(session.webDriverUrl);
    if (driver.protocol !== 'https:' || !driver.hostname.endsWith('.usestring.ai')) throw Error('Invalid driver.');
    const endpoint = driver.href.replace(/\/$/, '') + '/session';
    const created = await request(endpoint, 'POST', { capabilities: { alwaysMatch: { browserName: 'chrome' } } });
    const tab = endpoint + '/' + encodeURIComponent(created.value.sessionId);
    const execute = async (script: string, args: unknown[] = []) => (await request(tab + '/execute/sync', 'POST', { script, args })).value;
    await request(tab + '/url', 'POST', { url });
    const guard = async () => { if (!official((await request(tab + '/url', 'GET')).value)) throw Error('Portal authentication or external navigation required.'); };
    return {
      close,
      async observe() {
        await guard();
        return execute(`
          const visible=e=>!!e.getClientRects().length && getComputedStyle(e).visibility!=='hidden';
          window.__la311=Array.from(document.querySelectorAll('input:not([type=hidden]),select,textarea,button,a,[role=option],input[type=submit]')).filter(e=>visible(e)&&!e.disabled);
          return {url:location.href,heading:Array.from(document.querySelectorAll('h1,h2,h3')).filter(visible).map(e=>e.innerText).join(' '),text:document.body.innerText,
            errors:Array.from(document.querySelectorAll('[role=alert],.validation-summary-errors,.field-validation-error')).filter(visible).map(e=>e.innerText),
            controls:window.__la311.map((e,i)=>({id:'c'+i,disclosure:e.getAttribute('data-toggle')==='collapse'&&!!e.getAttribute('data-target'),label:[...(e.labels||[])].map(l=>l.innerText).join(' ')||e.getAttribute('aria-label')||e.innerText||e.placeholder||e.name||'',kind:e.getAttribute('role')==='option'?'option':e.tagName==='SELECT'?'select':e.tagName==='TEXTAREA'?'textarea':e.type||e.tagName.toLowerCase(),required:e.required||e.getAttribute('aria-required')==='true',value:e.value||'',options:e.options?Array.from(e.options).map((o,j)=>({id:'o'+j,label:o.text})):[]}))};`);
      },
      async fill(id, value) {
        await guard();
        const result = await execute(`const e=window.__la311?.[Number(arguments[0].slice(1))]; if(!e||!e.getClientRects().length||e.disabled) return false;
          if(e.tagName==='SELECT'){const o=Array.from(e.options).find(o=>o.text.trim().toLowerCase()===arguments[1].trim().toLowerCase());if(!o)return false;e.value=o.value;}
          else if(['checkbox','radio'].includes(e.type)){if(!['true','false'].includes(arguments[1]))return false;e.checked=arguments[1]==='true';}
          else {const p=e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,arguments[1]);}
          e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true;`, [id, value]);
        if (!result) throw Error('A required portal field cannot be completed.');
      },
      async click(id) {
        await guard();
        if (!/^c\d+$/.test(id)) throw Error('Invalid control.');
        const element = await execute('return window.__la311?.[Number(arguments[0].slice(1))]', [id]);
        const eid = element?.['element-6066-11e4-a52e-4f735466cecf'];
        if (!eid) throw Error('Portal control changed.');
        await request(tab + '/element/' + encodeURIComponent(eid) + '/click', 'POST', {});
      },
    };
  } catch (error) { await close().catch(() => {}); throw error; }
}
