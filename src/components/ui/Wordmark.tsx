/* LemonAid wordmark: a lemon drawn as a highlighter stroke, plus the name. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-extrabold tracking-tight ${className ?? ""}`}>
      <svg aria-hidden viewBox="0 0 32 32" className="size-8">
        <ellipse cx="16" cy="17" rx="12" ry="9.5" transform="rotate(-28 16 17)" fill="var(--color-lemon)" stroke="var(--color-ink)" strokeWidth="2.2" />
        <path d="M24.5 7.2c1.6-.9 3.3-.9 4.5-.2" fill="none" stroke="var(--color-ink)" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M10 19.5l4 3.5 8-9" fill="none" stroke="var(--color-ink)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="font-serif text-[1.6rem] font-normal tracking-normal">LemonAid</span>
    </span>
  );
}
