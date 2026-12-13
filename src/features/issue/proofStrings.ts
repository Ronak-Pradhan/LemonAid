import { useCallback } from "react";
import { useLang, type Lang } from "../../lib/i18n.tsx";

/*
  Proof package strings (T17), in every app language. Only the screen around the
  document is translated: the document itself stays in English because it is
  what the resident hands to HPD, a court or a lawyer. Lookups fall back to the
  shared dictionary and then to English.
*/
type Dict = Record<string, string>;

const en: Dict = {
  "proof.link": "Proof package",
  "proof.link.hint": "Print-ready record of every attempt",
  "proof.back": "Back to the repair record",
  "proof.print": "Print or save as PDF",
  "proof.loading": "Building the proof package",
  "proof.notFound": "We could not open this proof package",
  "proof.notFound.body": "Check the link. It is the repair record link with /proof at the end.",
  "proof.englishNote": "",
};

const es: Dict = {
  "proof.link": "Paquete de pruebas",
  "proof.link.hint": "Registro de cada intento, listo para imprimir",
  "proof.back": "Volver al registro de la reparación",
  "proof.print": "Imprimir o guardar como PDF",
  "proof.loading": "Preparando el paquete de pruebas",
  "proof.notFound": "No pudimos abrir este paquete de pruebas",
  "proof.notFound.body": "Revise el enlace. Es el enlace del registro de la reparación con /proof al final.",
  "proof.englishNote": "El documento está en inglés para que pueda entregarlo a HPD, a un tribunal o a un abogado.",
};

const zh: Dict = {
  "proof.link": "证据包",
  "proof.link.hint": "每轮维修的记录，可直接打印",
  "proof.back": "返回维修记录",
  "proof.print": "打印或另存为 PDF",
  "proof.loading": "正在生成证据包",
  "proof.notFound": "无法打开这个证据包",
  "proof.notFound.body": "请检查链接。它是维修记录链接末尾加上 /proof。",
  "proof.englishNote": "此文件为英文，方便你提交给 HPD、法院或律师。",
};

const hi: Dict = {
  "proof.link": "सबूत पैकेज",
  "proof.link.hint": "हर कोशिश का रिकॉर्ड, प्रिंट के लिए तैयार",
  "proof.back": "मरम्मत रिकॉर्ड पर वापस",
  "proof.print": "प्रिंट करें या PDF के रूप में सेव करें",
  "proof.loading": "सबूत पैकेज तैयार हो रहा है",
  "proof.notFound": "हम यह सबूत पैकेज नहीं खोल पाए",
  "proof.notFound.body": "लिंक जांचें। यह मरम्मत रिकॉर्ड का ही लिंक है, जिसके आख़िर में /proof है।",
  "proof.englishNote": "यह दस्तावेज़ अंग्रेज़ी में है, ताकि आप इसे HPD, अदालत या वकील को दे सकें।",
};

const bn: Dict = {
  "proof.link": "প্রমাণের প্যাকেজ",
  "proof.link.hint": "প্রতিটি চেষ্টার প্রিন্ট করার উপযোগী রেকর্ড",
  "proof.back": "মেরামতের রেকর্ডে ফিরে যান",
  "proof.print": "প্রিন্ট করুন বা PDF হিসেবে সেভ করুন",
  "proof.loading": "প্রমাণের প্যাকেজ তৈরি হচ্ছে",
  "proof.notFound": "এই প্রমাণের প্যাকেজ খোলা যায়নি",
  "proof.notFound.body": "লিংকটি দেখুন। এটি মেরামতের রেকর্ডের লিংক, শেষে /proof যোগ করা।",
  "proof.englishNote": "এই কাগজটি ইংরেজিতে রাখা হয়েছে, যাতে আপনি এটি HPD, আদালত বা আইনজীবীর কাছে দিতে পারেন।",
};

const ur: Dict = {
  "proof.link": "ثبوت کا پیکج",
  "proof.link.hint": "ہر کوشش کا پرنٹ کے لیے تیار ریکارڈ",
  "proof.back": "مرمت کے ریکارڈ پر واپس جائیں",
  "proof.print": "پرنٹ کریں یا PDF کے طور پر محفوظ کریں",
  "proof.loading": "ثبوت کا پیکج تیار ہو رہا ہے",
  "proof.notFound": "ہم یہ ثبوت کا پیکج نہیں کھول سکے",
  "proof.notFound.body": "لنک چیک کریں۔ یہ مرمت کے ریکارڈ کا لنک ہے جس کے آخر میں /proof ہے۔",
  "proof.englishNote": "یہ دستاویز انگریزی میں ہے تاکہ آپ اسے HPD، عدالت یا وکیل کو دے سکیں۔",
};

export const proofDicts: Record<Lang, Dict> = { en, es, zh, hi, bn, ur };

export function useProofT() {
  const { lang, t } = useLang();
  const tp = useCallback((key: string) => proofDicts[lang]?.[key] ?? en[key] ?? t(key), [lang, t]);
  return { lang, t: tp };
}
