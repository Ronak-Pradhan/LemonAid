import { describe, expect, it } from "vitest";
import { keyFor, prefill311, valuesFor, type Control, type PortalBrowser, type View } from "./portal311.ts";

const URL311 = "https://portal.311.nyc.gov/article/?kanumber=KA-01036";
const c = (id: string, label: string, kind = "text", extra: Partial<Control> = {}): Control =>
  ({ id, label, kind, required: false, disclosure: false, value: "", options: [], ...extra });

/** A scripted portal: pages advance on "Next"; records every fill and click. */
function fakePortal(pages: Control[][], opts: { afterSubmit?: string } = {}) {
  let page = -1; // -1 = article page with the entry link
  const fills: Record<string, string> = {};
  const clicks: string[] = [];
  let text = "Heat or Hot Water Complaint Apartment";
  const b: PortalBrowser = {
    async observe(): Promise<View> {
      const controls = page < 0
        ? [c("entry", "Report a heat or hot water problem affecting a single apartment.", "a")]
        : pages[page].map((x) => ({ ...x, value: fills[x.id] ?? x.value }));
      return { url: URL311, heading: "Step " + (page + 1), text, controls, errors: [] };
    },
    async fill(id, value) {
      fills[id] = value;
      return true;
    },
    async click(id) {
      clicks.push(id);
      if (id === "entry" || id.startsWith("next")) page++;
      if (id.startsWith("submit")) throw Error("never");
    },
    async pageText() {
      if (opts.afterSubmit) text = opts.afterSubmit;
      return { url: URL311, text };
    },
  };
  return { b, fills, clicks };
}

const details = {
  category: "heat_hot_water" as const,
  address: "260 Ocean Parkway, Brooklyn, NY 11218",
  unit: "4B",
  description: "No heat: radiator cold",
  contact: { name: "Ana Maria Lopez", phone: "917 555 0100", email: "ana@example.com" },
};
const noWait = { wait: async () => {}, handoffMs: 0 };

describe("portal311 prefill", () => {
  it("matches the portal's real labels, including Apartment #", () => {
    expect(keyFor("Apartment #")).toBe("unit");
    expect(keyFor("Apartment # *")).toBe("unit");
    expect(keyFor("Address*")).toBe("address");
    expect(keyFor("Leave this field blank")).toBeNull();
    expect(keyFor("Primary Phone")).toBe("phone");
  });

  it("splits names and pulls the ZIP and borough from the address", () => {
    const v = valuesFor(details);
    expect(v).toMatchObject({ firstName: "Ana", lastName: "Maria Lopez", zip: "11218", borough: "Brooklyn", location: "Apartment" });
  });

  it("fills every known field across pages, never the honeypot, and stops before Submit", async () => {
    const { b, fills, clicks } = fakePortal([
      [c("addr", "Address", "text", { required: true }), c("apt", "Apartment #"), c("trap", "Leave this field blank"), c("next1", "Next", "button")],
      [c("desc", "Description", "textarea"), c("next2", "Next", "button")],
      [c("fn", "First Name"), c("ln", "Last Name"), c("ph", "Phone"), c("em", "Email"), c("next3", "Next", "button")],
      [c("submit", "Submit", "button")],
    ]);
    const steps: string[] = [];
    const out = await prefill311(b, details, async (s, p) => void steps.push(s + (p?.reason ? ":" + p.reason : "")), noWait);
    expect(out).toBe("review");
    expect(fills).toEqual({
      addr: "260 Ocean Parkway, Brooklyn, NY 11218", apt: "4B", desc: "No heat: radiator cold",
      fn: "Ana", ln: "Maria Lopez", ph: "917 555 0100", em: "ana@example.com",
    });
    expect(clicks).not.toContain("submit");
    expect(steps.at(-1)).toBe("handoff:review");
  });

  it("hands over when a required field is unknown, without clicking Next", async () => {
    const { b, clicks } = fakePortal([[c("addr", "Address"), c("x", "Date problem started", "text", { required: true }), c("next1", "Next", "button")]]);
    expect(await prefill311(b, details, async () => {}, noWait)).toBe("unknown_field");
    expect(clicks).toEqual(["entry"]);
  });

  it("hands over at the address picker instead of guessing a suggestion", async () => {
    const { b } = fakePortal([[c("addr", "Address"), c("opt", "260 OCEAN PARKWAY, BROOKLYN", "option"), c("next1", "Next", "button")]]);
    expect(await prefill311(b, details, async () => {}, noWait)).toBe("address");
  });

  it("records the confirmation number when the tenant submits", async () => {
    const { b } = fakePortal([[c("submit", "Submit", "button")]], { afterSubmit: "Thank you. Your Service Request number is 311-12345678." });
    const seen: Record<string, string>[] = [];
    const out = await prefill311(b, details, async (s, p) => void (s === "filed" && seen.push(p!)), { wait: async () => {}, handoffMs: 50 });
    expect(out).toBe("filed");
    expect(seen[0]).toEqual({ confirmation: "311-12345678" });
  });

  it("stops at the real portal's Review page and never presses Complete and Submit", async () => {
    const { b, clicks } = fakePortal([
      [c("addr", "Address"), c("next1", "Next", "button")],
      [c("back", "Back", "button"), c("submit-real", "Complete and Submit", "button")],
    ]);
    const steps: string[] = [];
    expect(await prefill311(b, details, async (s, p) => void steps.push(s + (p?.reason ? ":" + p.reason : "")), noWait)).toBe("review");
    expect(clicks).not.toContain("submit-real");
    expect(steps.at(-1)).toBe("handoff:review");
  });

  it("matches the real Who page labels", () => {
    expect(keyFor("Tenant First Name")).toBe("firstName");
    expect(keyFor("Tenant Last Name")).toBe("lastName");
    expect(keyFor("Tenant Phone Number")).toBe("phone");
    expect(keyFor("Tenant Email")).toBe("email");
    expect(keyFor("Building Owner First Name")).toBe("ownerFirst");
    expect(keyFor("Building Owner Phone")).toBe("ownerPhone");
    expect(keyFor("Primary Language")).toBe("language");
    expect(keyFor("What time of day does the problem occur?")).toBe("heatTime");
  });
});
