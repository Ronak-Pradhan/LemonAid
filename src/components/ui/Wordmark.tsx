/*
  LemonAid wordmark: the app icon (public/icon.svg, the same file as the favicon,
  so the header and the browser tab always match) plus the name.
*/
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 font-extrabold tracking-tight ${className ?? ""}`}>
      <img src="/icon.svg" alt="" width={32} height={32} className="size-8 shrink-0" />
      <span className="text-xl">LemonAid</span>
    </span>
  );
}
