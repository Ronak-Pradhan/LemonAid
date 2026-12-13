import { Bug, Droplets, FileText, Flame, PaintBucket, ShieldAlert, Wrench, Zap, type LucideIcon } from "lucide-react";
import type { Category, Severity } from "@shared/contract";

/** SVG icon per problem category (replaces LemonAid 1's emoji). */
export const CATEGORY_ICON: Record<Category, LucideIcon> = {
  heat_hot_water: Flame,
  mold_leak: Droplets,
  pests: Bug,
  plumbing: Wrench,
  electrical: Zap,
  lead_paint: PaintBucket,
  safety_structural: ShieldAlert,
  other: FileText,
};

/** Severity is information: tint classes from the status palette. */
export const SEVERITY_CLASS: Record<Severity, string> = {
  high: "bg-alert-tint text-alert",
  medium: "bg-wait-tint text-wait",
  low: "bg-paper text-ink-2 border border-rule",
};
