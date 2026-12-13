import { Bot } from "lucide-react";
import { VIA_MCP, type IssueEvent } from "@shared/contract";

/**
 * Bilt P6: marks an activity line an AI agent carried out for the resident through
 * LemonAid's MCP server. "Filed by" for the record itself, "Through" for the rest.
 */
export function ViaAgent({ event, t }: { event: IssueEvent; t: (key: string) => string }) {
  if (event.params?.via !== VIA_MCP) return null;
  return (
    <span className="mt-1 inline-flex items-center gap-1.5 rounded-md border border-info/30 bg-info-tint px-2 py-0.5 text-sm font-medium text-info">
      <Bot aria-hidden className="size-4" />
      {t(event.kind === "created" ? "mcp.filed" : "mcp.via")}
    </span>
  );
}
