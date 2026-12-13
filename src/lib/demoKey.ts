/*
  Presenter demo key. Opening any page with ?demo=<key> stores the key on this
  browser (?demo=off clears it) and removes it from the address bar. The 311
  page sends it so the server can return the presenter's prefilled details
  (NYC311_DEMO). Without the right key the server returns nothing.
*/
const STORE = "lemonaid.demoKey";

export function captureDemoKey(): void {
  try {
    const url = new URL(window.location.href);
    const key = url.searchParams.get("demo");
    if (key === null) return;
    if (key === "off" || !key.trim()) localStorage.removeItem(STORE);
    else localStorage.setItem(STORE, key.trim());
    url.searchParams.delete("demo");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  } catch {
    /* storage blocked: demo autofill just stays off */
  }
}

export function demoHeaders(): Record<string, string> {
  try {
    const key = localStorage.getItem(STORE);
    return key ? { "x-lemonaid-demo": key } : {};
  } catch {
    return {};
  }
}
