import { describe, expect, it } from "vitest";
import { formatCurrency, formatNumber, intlLocale, pluralForm } from "./locale.ts";
import { elapsed } from "../features/issue/time.ts";
import { seconds } from "../features/escalate/runState.ts";

describe("locale formatting", () => {
  it("maps every app language to an Intl locale", () => {
    expect(["en", "es", "zh", "hi", "bn"].map(intlLocale)).toEqual(["en-US", "es-US", "zh-CN", "hi-IN", "bn-BD-u-nu-latn"]);
    expect(intlLocale("xx")).toBe("en-US");
  });

  it("follows each language's plural rules", () => {
    expect([0, 1, 2].map((n) => pluralForm("en", n))).toEqual(["other", "one", "other"]);
    expect([0, 1, 2].map((n) => pluralForm("zh", n))).toEqual(["other", "other", "other"]);
    expect([0, 1, 2].map((n) => pluralForm("hi", n))).toEqual(["one", "one", "other"]);
    expect([0, 1, 2].map((n) => pluralForm("bn", n))).toEqual(["one", "one", "other"]);
  });

  it("keeps Western digits and the plain $ sign", () => {
    expect(formatNumber(12345, "bn")).toBe("12,345");
    expect(formatCurrency(1234, "zh", 0)).toBe("$1,234");
    expect(formatCurrency(1234, "hi", 0)).toBe("$1,234");
    expect(formatCurrency(1234, "bn", 0)).toBe("$1,234");
    expect(formatCurrency(12.5, "bn", 2)).toBe("$12.50");
    expect(formatCurrency(-5, "bn", 0)).toBe("-$5");
  });

  it("writes elapsed time and run-log seconds with the reader's units", () => {
    const now = Date.parse("2026-12-13T12:00:00Z");
    const ago = (s: number) => new Date(now - s * 1000).toISOString();
    expect(elapsed(ago(6 * 86_400 + 14 * 3600), now, "en")).toBe("6 d 14 h");
    expect(elapsed(ago(6 * 86_400 + 14 * 3600), now, "zh")).toBe("6天 14小时");
    expect(elapsed(ago(20), now, "hi")).toBe("1 मिनट से कम");
    expect(seconds(1200, "zh")).toBe("1.2秒");
    expect(seconds(1200, "en")).toBe("1.2 sec");
  });
});
