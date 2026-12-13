import { FlaskConical, ShieldCheck } from "lucide-react";
import type { VerifiedResident } from "@shared/contract";
import { cx } from "../../components/ui/index.ts";
import { useLang, type Lang } from "../../lib/i18n.tsx";

/*
  Verified resident sign-off (T15, P1). Shown wherever a confirmation is shown.
  The lease check is a prototype on stand-in data, and the label always says so.
*/
export const STRINGS: Record<Lang, { verified: string; prototype: string }> = {
  en: {
    verified: "Confirmed by the verified resident of Apt {unit} (Bilt lease)",
    prototype: "Prototype of a Bilt capability: sample lease data",
  },
  es: {
    verified: "Confirmado por el residente verificado del apto. {unit} (contrato en Bilt)",
    prototype: "Prototipo de una función de Bilt: datos de contrato de ejemplo",
  },
  zh: {
    verified: "已由公寓 {unit} 的认证住户确认（Bilt 租约）",
    prototype: "Bilt 功能原型：示例租约数据",
  },
  hi: {
    verified: "अपार्टमेंट {unit} के वेरिफ़ाइड निवासी ने पुष्टि की (Bilt लीज़)",
    prototype: "Bilt फ़ीचर का प्रोटोटाइप: सैंपल लीज़ डेटा",
  },
  bn: {
    verified: "অ্যাপ্ট {unit}-এর যাচাইকৃত বাসিন্দা নিশ্চিত করেছেন (Bilt লিজ)",
    prototype: "Bilt-এর একটি সুবিধার প্রোটোটাইপ: নমুনা লিজ তথ্য",
  },
  ur: {
    verified: "اپارٹمنٹ {unit} کے تصدیق شدہ رہائشی نے تصدیق کی (Bilt لیز)",
    prototype: "Bilt کی ایک صلاحیت کا پروٹوٹائپ: نمونے کا لیز ڈیٹا",
  },
};

export function VerifiedBadge({ resident, className }: { resident?: VerifiedResident; className?: string }) {
  const { lang } = useLang();
  if (!resident) return null;
  const s = STRINGS[lang];
  return (
    <div className={cx("space-y-1.5 rounded-[var(--radius-control)] border border-ok/40 bg-sheet p-3", className)}>
      <p className="flex items-start gap-2 font-semibold text-ok">
        <ShieldCheck aria-hidden className="mt-0.5 size-5 shrink-0" />
        <span>{s.verified.replace("{unit}", resident.unit)}</span>
      </p>
      <p className="flex items-start gap-1.5 text-sm text-ink-2">
        <FlaskConical aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>{s.prototype}</span>
      </p>
    </div>
  );
}
