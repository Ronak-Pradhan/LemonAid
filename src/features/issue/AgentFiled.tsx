import { useState, type ChangeEvent } from "react";
import { Bot, Camera, KeyRound } from "lucide-react";
import type { IssueResponse, LandlordLinkResponse } from "@shared/contract";
import { Button, Card, cx } from "../../components/ui/index.ts";
import { api } from "../../lib/api.ts";
import { useLang } from "../../lib/i18n.tsx";
import { resizeImage } from "../../lib/resizeImage.ts";

/*
  Bilt P6: what the resident finishes on the page for a repair an AI agent filed
  through LemonAid's MCP server. Agents never get link keys, so the landlord link
  is handed over here, once; and a repair filed from words gets its photo here.
*/

/** The resident adds the photo of the problem; the landlord's after-photo is checked against it. */
export function AddPhotoCard({ issueId }: { issueId: string }) {
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.append("image", await resizeImage(file).catch(() => file), "before.jpg");
      await api<IssueResponse>(`/api/issues/${encodeURIComponent(issueId)}/before-photo`, { method: "POST", body: form });
      // The live socket brings the photo to every screen.
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "That did not go through.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card tone="wait" as="section" aria-labelledby="agent-photo" className="max-w-xl">
      <h3 id="agent-photo" className="flex items-start gap-2 text-lg font-bold">
        <Bot aria-hidden className="mt-1 size-5 shrink-0" /> {t("agent.photo.title")}
      </h3>
      <p className="mt-1">{t("agent.photo.body")}</p>
      <label
        className={cx(
          "mt-4 inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-control)] bg-ink px-5 font-semibold text-white sm:w-auto",
          "transition-colors duration-150 hover:bg-[#22325a] focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-info",
          busy && "pointer-events-none opacity-55",
        )}
      >
        {busy ? (
          <span aria-hidden className="size-5 animate-spin rounded-full border-2 border-white/40 border-t-white motion-reduce:animate-none" />
        ) : (
          <Camera aria-hidden className="size-5" />
        )}
        <span>{t("agent.photo.cta")}</span>
        <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={onChange} />
      </label>
      {error && (
        <p role="alert" className="mt-3 text-alert">
          {error}
        </p>
      )}
    </Card>
  );
}

/** One-time handoff of the landlord link to the resident's own page. */
export function LandlordLinkCard({ issueId, onLink }: { issueId: string; onLink: (url: string) => void }) {
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function reveal() {
    setBusy(true);
    setError("");
    try {
      const { landlordUrl } = await api<LandlordLinkResponse>(`/api/issues/${encodeURIComponent(issueId)}/landlord-link`, { method: "POST", json: {} });
      sessionStorage.setItem(`landlordUrl:${issueId}`, landlordUrl);
      onLink(landlordUrl);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "That did not go through.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={t("agent.link.title")}>
      <p className="text-ink-2">{t("agent.link.body")}</p>
      <Button className="mt-3" variant="secondary" icon={<KeyRound aria-hidden className="size-5" />} loading={busy} onClick={reveal}>
        {t("agent.link.cta")}
      </Button>
      {error && (
        <p role="alert" className="mt-3 text-alert">
          {error}
        </p>
      )}
    </Card>
  );
}
