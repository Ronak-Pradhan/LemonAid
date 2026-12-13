import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { CATEGORY_LABELS, type RepairIssue } from "../../../../shared/contract.ts";
import { projectFile } from "../paths.ts";
import { portalUrl, prefill311, webdriverBrowser, type PortalDetails } from "./portal311.ts";
import capture from "../../../../fixtures/string/run311.json" with { type: "json" };

export const recording = capture;
export const stepText = {
  open: "Opened the practice form.",
  problem: "Filled in the problem.",
  location: "Selected apartment as the location.",
  address: "Filled in the building address.",
  apartment: "Filled in the apartment number.",
  contact: "Handed contact entry to the tenant.",
  review: "Stopped at Review. Nothing was filed.",
  portal: "Opened the official NYC311 complaint form.",
  page: "Filled in what LemonAid knows on this page.",
  handoff: "Handed the form to the tenant to check and submit.",
  filed: "The tenant submitted the complaint to NYC311.",
} as const;
type Step = keyof typeof stepText;
type Progress = (step: Step, params?: Record<string, string>) => Promise<void>;
export const replayUrl = (id: string, runId: string) =>
  recording.liveViewUrl.replace("{id}", encodeURIComponent(id)).replace("{runId}", encodeURIComponent(runId));

export async function replay311(progress: Progress, wait = (ms: number) => delay(ms)) {
  let elapsed = 0;
  for (const frame of recording.steps) {
    await wait(frame.atMs - elapsed);
    await progress(frame.action as Step);
    elapsed = frame.atMs;
  }
}

const sessions = "https://browser.usestring.ai/v1/sessions";

async function request(url: string, method: string, body?: unknown, headers?: Record<string, string>) {
  const response = await fetch(url, {
    method, headers: { "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(12_000),
  });
  // Driver URLs and provider error bodies can contain session credentials.
  if (!response.ok) throw new Error("String could not continue this session.");
  return response.status === 204 ? null : response.json();
}

// The official portal creates a draft on entry. Load the network-isolated local
// practice document into String's browser so even a live rehearsal cannot file.
export async function openLive311(issue: Pick<RepairIssue, "category" | "address" | "unit">, runId: string) {
  const html = await readFile(projectFile("fixtures/string/practice.html"), "utf8");
  const headers = { Authorization: 'Bearer ' + process.env.STRING_API_KEY };
  const session = await request(sessions, "POST", {
    takeover: true, timeout: "8m", record: false,
  }, { ...headers, "Idempotency-Key": runId });
  const sessionUrl = sessions + "/" + encodeURIComponent(session.id);
  const close = async () => { await request(sessionUrl, "DELETE", undefined, headers); };
  try {
    const driver = new URL(session.webDriverUrl);
    if (driver.protocol !== "https:" || !driver.hostname.endsWith(".usestring.ai")) throw Error("Invalid driver URL.");
    const endpoint = driver.href.replace(/\/$/, "") + "/session";
    const created = await request(endpoint, "POST", { capabilities: { alwaysMatch: { browserName: "chrome" } } });
    const tab = endpoint + "/" + encodeURIComponent(created.value.sessionId);
    await request(tab + "/url", "POST", { url: "data:text/html;charset=utf-8," + encodeURIComponent(html) });
    const link = await request(sessionUrl + "/links", "POST", { type: "takeover", ttl: "7m" }, headers);
    const viewer = new URL(link.url);
    if (viewer.protocol !== "https:" || !viewer.hostname.endsWith(".usestring.ai")) throw Error("Invalid viewer URL.");
    const execute = (script: string, args: unknown[] = []) => request(tab + "/execute/sync", "POST", { script, args });
    return {
      liveViewUrl: viewer.href,
      close,
      async run(progress: Progress) {
        await progress("open");
        const fields = { problem: CATEGORY_LABELS[issue.category], location: "Apartment", address: issue.address, apartment: issue.unit };
        for (const field of ["problem", "location", "address", "apartment"] as const) {
          await execute("document.getElementById(arguments[0]).value = arguments[1]", [field, fields[field]]);
          await progress(field);
        }
        await execute("document.querySelector('#details').hidden = true; document.querySelector('#contact').hidden = false");
        await progress("contact");
        // Only observe the Review heading. Never read or drive the contact fields.
        const until = Date.now() + 6 * 60_000;
        while (Date.now() < until) {
          await delay(1000);
          if ((await execute("return document.querySelector('#review')?.hidden === false")).value === true) {
            await progress("review");
            return;
          }
        }
        throw Error("The tenant handoff expired.");
      },
    };
  } catch (error) {
    await close().catch(() => {});
    throw error;
  }
}

/** Whether String should drive the real portal instead of the practice copy. */
export const portalEnabled = () => process.env.ENABLE_NYC311_PORTAL === "1";

/**
 * Real portal: String fills what LemonAid knows, never presses Submit, and
 * hands the same live view to the tenant (takeover link) to finish.
 */
export async function openPortal311(details: PortalDetails, runId: string) {
  const headers = { Authorization: "Bearer " + process.env.STRING_API_KEY };
  const session = await request(sessions, "POST", { takeover: true, timeout: "10m", record: false }, { ...headers, "Idempotency-Key": runId });
  const sessionUrl = sessions + "/" + encodeURIComponent(session.id);
  const close = async () => { await request(sessionUrl, "DELETE", undefined, headers); };
  try {
    const driver = new URL(session.webDriverUrl);
    if (driver.protocol !== "https:" || !driver.hostname.endsWith(".usestring.ai")) throw Error("Invalid driver URL.");
    const endpoint = driver.href.replace(/\/$/, "") + "/session";
    const created = await request(endpoint, "POST", { capabilities: { alwaysMatch: { browserName: "chrome" } } });
    const tab = endpoint + "/" + encodeURIComponent(created.value.sessionId);
    await request(tab + "/url", "POST", { url: portalUrl(details.category) });
    const link = await request(sessionUrl + "/links", "POST", { type: "takeover", ttl: "9m" }, headers);
    const viewer = new URL(link.url);
    if (viewer.protocol !== "https:" || !viewer.hostname.endsWith(".usestring.ai")) throw Error("Invalid viewer URL.");
    const browser = webdriverBrowser(tab, request);
    return {
      liveViewUrl: viewer.href,
      close,
      async run(progress: Progress) {
        await prefill311(browser, details, progress);
      },
    };
  } catch (error) {
    await close().catch(() => {});
    throw error;
  }
}
