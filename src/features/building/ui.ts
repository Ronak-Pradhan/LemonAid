export { api } from "../../lib/api";
import {
  Bug,
  Droplets,
  FileText,
  Flame,
  PaintBucket,
  ShieldAlert,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { Category } from "../../../shared/contract.ts";

export const CATEGORY_META: Record<Category, { label: string; icon: LucideIcon; question: string }> = {
  heat_hot_water: {
    label: "Heat & hot water",
    icon: Flame,
    question: "How often did heat or hot water fail last winter, and how long did repairs take?",
  },
  mold_leak: {
    label: "Mold & leaks",
    icon: Droplets,
    question: "Where have there been leaks or mold, and was the source fixed or only painted over?",
  },
  pests: {
    label: "Pests",
    icon: Bug,
    question: "Which pests have been reported, and how often does an exterminator visit?",
  },
  plumbing: {
    label: "Plumbing",
    icon: Wrench,
    question: "Have there been clogs, backups or low water pressure in this unit?",
  },
  electrical: {
    label: "Electrical",
    icon: Zap,
    question: "When was the wiring last inspected, and do breakers trip often?",
  },
  lead_paint: {
    label: "Paint & lead",
    icon: PaintBucket,
    question: "Has the unit been tested for lead paint? Can I see the lead disclosure form?",
  },
  safety_structural: {
    label: "Safety & structure",
    icon: ShieldAlert,
    question: "Do all doors, windows, locks and smoke and carbon monoxide detectors work?",
  },
  other: {
    label: "Other",
    icon: FileText,
    question: "What repairs are still open in this building, and when will they be finished?",
  },
};

export const formatDate = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      })
    : "unknown date";

/** Today's date in New York as YYYY-MM-DD. */
export const todayInNyc = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/New_York" });

export const plural = (n: number, word: string) => `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;

export const buttonClass =
  "inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-3 text-lg font-bold text-white transition-colors hover:bg-teal-dark disabled:cursor-not-allowed disabled:bg-line disabled:text-muted";
export const secondaryButtonClass =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-ink px-4 py-2 font-bold text-ink transition-colors hover:bg-ink hover:text-white";
export const inputClass =
  "mt-1 block min-h-12 w-full rounded-lg border-2 border-line bg-white px-4 py-3 text-ink placeholder:text-muted/80 focus:border-teal";
export const labelClass = "block font-bold";
export const panelClass = "rounded-xl border border-line bg-white p-5";
export const linkClass =
  "inline-flex min-h-11 items-center gap-1 font-bold text-blue-800 underline underline-offset-4 hover:text-teal-dark";
