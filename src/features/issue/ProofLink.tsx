import { Link } from "react-router";
import { ChevronRight, FileText } from "lucide-react";
import { useProofT } from "./proofStrings.ts";

/**
 * Link to the printable proof package (T17). The URL never carries a link token,
 * so the resident or the landlord can forward it to HPD as is.
 */
export function ProofLink({ issueId }: { issueId: string }) {
  const { t } = useProofT();
  return (
    <Link
      to={`/issue/${encodeURIComponent(issueId)}/proof`}
      className="group flex min-h-14 items-center gap-3 rounded-[var(--radius-surface)] border border-rule bg-sheet px-4 py-3 transition-colors duration-150 hover:bg-paper"
    >
      <FileText aria-hidden className="size-6 shrink-0" />
      <span className="min-w-0">
        <span className="block font-semibold underline-offset-4">{t("proof.link")}</span>
        <span className="block text-sm text-ink-2">{t("proof.link.hint")}</span>
      </span>
      <ChevronRight aria-hidden className="ml-auto size-5 shrink-0 text-ink-2 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" />
    </Link>
  );
}
