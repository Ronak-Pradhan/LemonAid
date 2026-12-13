import { useCallback, useEffect, useState } from "react";
import type { IssueResponse, PublicIssue, Role } from "@shared/contract";
import { api } from "./api.ts";
import { createIssueConnection } from "./issueConnection.ts";

/**
 * Live view of one repair issue. The token decides the role (none = tenant,
 * landlord link token, pro link token). Every screen on the same issue updates
 * together; a dropped socket refetches on reconnect.
 */
export function useIssue(id: string, token?: string) {
  const [issue, setIssue] = useState<PublicIssue | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [error, setError] = useState<string | null>(null);
  const query = token ? `?t=${encodeURIComponent(token)}` : "";

  const refetch = useCallback(async () => {
    try {
      const res = await api<IssueResponse>(`/api/issues/${id}${query}`);
      setIssue(res.issue);
      setRole(res.role);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [id, query]);

  useEffect(() => {
    const proto = location.protocol === "https:" ? "wss" : "ws";
    const conn = createIssueConnection({
      // The link token tells the server which role's view to push (landlord and pro never get the 311 prep).
      url: `${proto}://${location.host}/ws?issue=${encodeURIComponent(id)}${token ? `&t=${encodeURIComponent(token)}` : ""}`,
      onOpen: () => void refetch(),
      onIssue: setIssue,
    });
    return () => conn.close();
  }, [id, token, refetch]);

  /** POST /api/issues/:id/<action>; the socket delivers the new state to everyone. */
  const act = useCallback(
    async (action: string, body?: unknown) => {
      const res = await api<IssueResponse>(`/api/issues/${id}/${action}${query}`, {
        method: "POST",
        json: body ?? {},
      });
      setIssue(res.issue);
      return res.issue;
    },
    [id, query],
  );

  return { issue, role, error, act, refetch };
}
