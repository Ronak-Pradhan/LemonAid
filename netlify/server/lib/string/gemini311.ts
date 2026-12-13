/** Only this fixed vocabulary crosses the Gemini boundary. No page text or values. */
export const semanticKeys = ['address','unit','borough','zip','description','contactName','firstName','lastName','location','phone','email','problem'] as const;
export type SemanticKey = typeof semanticKeys[number];
export type SafeControl = { id: string; kind: string; candidates: SemanticKey[]; options: string[] };
export type Mapping = { control: string; key: SemanticKey; option?: string };
export async function verify311Model() {
  const key = process.env.NYC311_GEMINI_API_KEY || process.env.GEMINI_API_KEY;
  if (!key) throw Error('Gemini configuration unavailable.');
  const model = process.env.NYC311_GEMINI_MODEL || 'gemini-3.5-flash-lite';
  if (!/^[a-zA-Z0-9.-]+$/.test(model)) throw Error('Invalid Gemini model.');
  const base = 'https://generativelanguage.googleapis.com/v1beta/models/' + model;
  const headers = { 'x-goog-api-key': key, 'Content-Type': 'application/json' };
  const available = await fetch(base, { headers, signal: AbortSignal.timeout(12000) });
  if (!available.ok) throw Error('Configured Gemini model is unavailable.');
  const metadata = await available.json();
  if (!metadata.supportedGenerationMethods?.includes('generateContent')) throw Error('Model cannot generate content.');
  return { base, headers };
}
export async function map311Fields(controls: SafeControl[]): Promise<Mapping[]> {
  const { base, headers } = await verify311Model();
  // Reconstruct, never forward arbitrary properties supplied by the DOM/caller.
  const safe = controls.map(c => ({ id: c.id, kind: ['text','select','radio','checkbox','textarea'].includes(c.kind) ? c.kind : 'text', candidates: c.candidates.filter(k => semanticKeys.includes(k)), options: c.options.filter(o => /^o\d+$/.test(o)) }));
  if (safe.some(c => !/^c\d+$/.test(c.id))) throw Error('Invalid control identifier.');
  const response = await fetch(base + ':generateContent', { method: 'POST', headers, signal: AbortSignal.timeout(20000), body: JSON.stringify({
    systemInstruction: { parts: [{ text: 'Map controls only to their candidate semantic keys. Return JSON {"mappings":[{"control":"c0","key":"address"}]}. Omit ambiguous controls. Never propose navigation or code.' }] },
    contents: [{ role: 'user', parts: [{ text: JSON.stringify(safe) }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0 },
  }) });
  if (!response.ok) throw Error('Gemini field mapping unavailable.');
  const result = await response.json();
  const parsed = JSON.parse(result.candidates?.[0]?.content?.parts?.map((p: {text?: string}) => p.text || '').join('') || '{}');
  if (!Array.isArray(parsed.mappings)) throw Error('Invalid Gemini mapping.');
  return parsed.mappings.map((m: Mapping) => {
    const c = safe.find(c => c.id === m.control);
    if (!c || !c.candidates.includes(m.key) || (m.option !== undefined && !c.options.includes(m.option))) throw Error('Unapproved Gemini action.');
    return { control: m.control, key: m.key, ...(m.option ? { option: m.option } : {}) };
  });
}
