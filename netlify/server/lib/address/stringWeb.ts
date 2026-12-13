// String Web Access REST API (https://portal.usestring.ai/skill.md): search and fetch the
// live web. Server only; the key comes from STRING_API_KEY. Callers check isMock("string")
// first and use recorded fixtures when it is mocked or the key is missing.
const BASE = "https://request.usestring.ai/v1";

export type SearchResult = { title: string; url: string; snippet: string };

async function post(path: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<Response> {
  const key = process.env.STRING_API_KEY;
  if (!key) throw new Error("STRING_API_KEY is not set");
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`String ${path} returned HTTP ${res.status}`);
  }
  return res;
}

/** Google results through String: title, url, snippet for each organic result. */
export async function stringSearch(query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  const res = await post("/search", { query, country: "US", language: "en" }, signal);
  const data = (await res.json()) as { results?: Partial<SearchResult>[] };
  return (data.results ?? [])
    .filter((r): r is SearchResult => typeof r.url === "string" && typeof r.title === "string")
    .map((r) => ({ title: r.title, url: r.url, snippet: r.snippet ?? "" }));
}

/** One page as Markdown through String (renders JavaScript when asked). */
export async function stringFetch(url: string, opts: { executeJS?: boolean } = {}, signal?: AbortSignal): Promise<string> {
  const res = await post("/fetch", { url, format: "markdown", ...(opts.executeJS ? { executeJS: true } : {}) }, signal);
  const text = await res.text();
  // format: "markdown" answers with the page itself; tolerate the JSON envelope too.
  if (res.headers.get("content-type")?.includes("application/json")) {
    const data = JSON.parse(text) as { data?: unknown; body?: unknown };
    const page = data.data ?? data.body;
    if (typeof page !== "string") throw new Error("String fetch returned no page text");
    return page;
  }
  return text;
}
