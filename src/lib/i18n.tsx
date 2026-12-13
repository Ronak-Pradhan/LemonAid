import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export const LANGS = [
  { code: "en", native: "English" },
  { code: "es", native: "Español" },
  { code: "zh", native: "中文" },
  { code: "hi", native: "हिन्दी" },
  { code: "bn", native: "বাংলা" },
] as const;
export type Lang = (typeof LANGS)[number]["code"];

type Dict = Record<string, string>;

const en: Dict = {
  "common.language": "Language",
  "common.close": "Close",
  "common.skip": "Skip to content",
  "common.footer": "LemonAid shows information and official sources. It is not legal advice.",
  "home.title": "Get repairs done. Know a building before you sign.",
  "home.lede": "Free for tenants. Works in your language.",
  "home.report.title": "Something's wrong at home",
  "home.report.body": "Take a photo. See your rights, send a letter, and track the repair until it is really fixed.",
  "home.report.cta": "Report a problem",
  "home.address.title": "Thinking of renting here?",
  "home.address.body": "Type an address or paste a listing. See city records, repair speed and what tenants have said.",
  "home.address.cta": "Check an address",
  "home.landlord": "Landlord or super? Open the link the tenant sent you.",
  "home.proof": "When NYC inspectors recheck repairs landlords swore were fixed, one in three isn't.",
  "home.proof.figure": "1 in 3",
  "home.proof.source": "HPD report to the City Council, 2024",
  "status.open": "Open",
  "status.claimed": "Landlord claimed it",
  "status.fixed_pending": "Fixed, waiting for the resident",
  "status.confirmed": "Confirmed by the resident",
  "status.not_disputed": "Closed, not disputed",
  "status.escalated": "Sent to 311",
};

const es: Dict = {
  "common.language": "Idioma",
  "common.close": "Cerrar",
  "common.skip": "Ir al contenido",
  "common.footer": "LemonAid muestra información y fuentes oficiales. No es asesoría legal.",
  "home.title": "Consigue tus reparaciones. Conoce el edificio antes de firmar.",
  "home.lede": "Gratis para inquilinos. Funciona en tu idioma.",
  "home.report.title": "Algo anda mal en casa",
  "home.report.body": "Toma una foto. Conoce tus derechos, envía una carta y sigue la reparación hasta que de verdad esté arreglada.",
  "home.report.cta": "Reportar un problema",
  "home.address.title": "¿Estás pensando en alquilar aquí?",
  "home.address.body": "Escribe una dirección o pega un anuncio. Mira los registros de la ciudad, la rapidez de las reparaciones y lo que han dicho los inquilinos.",
  "home.address.cta": "Revisar una dirección",
  "home.landlord": "¿Eres el dueño o el súper? Abre el enlace que te envió el inquilino.",
  "home.proof": "Cuando los inspectores de NYC revisan reparaciones que los dueños juraron haber hecho, una de cada tres no lo está.",
  "home.proof.figure": "1 de 3",
  "home.proof.source": "Informe de HPD al Concejo Municipal, 2024",
  "status.open": "Abierto",
  "status.claimed": "El dueño lo aceptó",
  "status.fixed_pending": "Arreglado, falta el residente",
  "status.confirmed": "Confirmado por el residente",
  "status.not_disputed": "Cerrado, sin disputa",
  "status.escalated": "Enviado al 311",
};

const zh: Dict = {
  "common.language": "语言",
  "common.close": "关闭",
  "home.title": "把维修落实到位。签约前先了解这栋楼。",
  "home.lede": "租客免费使用。支持你的语言。",
  "home.report.title": "家里出了问题",
  "home.report.body": "拍一张照片。了解你的权利，发送信件，并跟进维修直到真正修好。",
  "home.report.cta": "报告问题",
  "home.address.title": "想在这里租房吗？",
  "home.address.body": "输入地址或粘贴房源链接。查看市政记录、维修速度和租客的评价。",
  "home.address.cta": "查询地址",
  "status.open": "未处理",
  "status.claimed": "房东处理中",
  "status.fixed_pending": "已修好，等待住户确认",
  "status.confirmed": "住户已确认",
  "status.not_disputed": "已关闭，无异议",
  "status.escalated": "已提交 311",
};

const hi: Dict = {
  "common.language": "भाषा",
  "common.close": "बंद करें",
  "home.title": "मरम्मत करवाएं। साइन करने से पहले बिल्डिंग को जानें।",
  "home.lede": "किरायेदारों के लिए मुफ़्त। आपकी भाषा में।",
  "home.report.title": "घर में कुछ गड़बड़ है",
  "home.report.cta": "समस्या बताएं",
  "home.address.title": "यहाँ किराए पर लेने की सोच रहे हैं?",
  "home.address.cta": "पता जांचें",
};

const bn: Dict = {
  "common.language": "ভাষা",
  "common.close": "বন্ধ করুন",
  "home.title": "মেরামত করিয়ে নিন। সই করার আগে বিল্ডিংটি জানুন।",
  "home.lede": "ভাড়াটেদের জন্য বিনামূল্যে। আপনার ভাষায়।",
  "home.report.title": "বাড়িতে কিছু সমস্যা হয়েছে",
  "home.report.cta": "সমস্যা জানান",
  "home.address.title": "এখানে ভাড়া নেওয়ার কথা ভাবছেন?",
  "home.address.cta": "ঠিকানা যাচাই করুন",
};

const dicts: Record<Lang, Dict> = { en, es, zh, hi, bn };

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (key: string) => string };
const LangContext = createContext<Ctx | null>(null);

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem("lang") as Lang) || "en");
  useEffect(() => {
    localStorage.setItem("lang", lang);
    document.documentElement.lang = lang;
  }, [lang]);
  const value = useMemo<Ctx>(() => ({ lang, setLang, t: (k) => dicts[lang][k] ?? en[k] ?? k }), [lang]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang() {
  const c = useContext(LangContext);
  if (!c) throw new Error("useLang outside LangProvider");
  return c;
}
export const useT = () => useLang().t;
