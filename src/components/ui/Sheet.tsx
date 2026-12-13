import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cx } from "./cx";
import { useT } from "../../lib/i18n";

/*
  Sheet = bottom sheet on phones, side panel from 768px. Built on <dialog> so focus
  trapping, Escape and the backdrop come from the browser.
*/
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useT();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className={cx(
        "m-0 mt-auto w-full max-w-none rounded-t-[var(--radius-surface)] bg-sheet p-0 text-ink backdrop:bg-ink/45",
        "md:mt-0 md:ml-auto md:h-dvh md:max-h-none md:w-[440px] md:rounded-none md:rounded-l-[var(--radius-surface)]",
        "open:animate-[sheet-in_220ms_var(--ease-out)]",
      )}
    >
      <div className="flex max-h-[85dvh] flex-col md:h-full md:max-h-none">
        <header className="flex items-center justify-between gap-3 border-b border-rule px-5 py-3">
          <h2 className="text-xl font-bold">{title}</h2>
          <button onClick={onClose} aria-label={t("common.close")} className="grid size-11 place-items-center rounded-[var(--radius-control)] hover:bg-paper">
            <X aria-hidden className="size-6" />
          </button>
        </header>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="mt-auto border-t border-rule px-5 py-3">{footer}</footer>}
      </div>
    </dialog>
  );
}
