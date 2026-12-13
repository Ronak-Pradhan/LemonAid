export const config = { schedule: "*/15 * * * *" };

export default async function tick(): Promise<void> {
  const site = process.env.URL;
  const secret = process.env.CRON_SECRET;
  if (!site || !secret) throw new Error("The scheduled tick requires URL and CRON_SECRET.");
  const response = await fetch(new URL("/api/cron/tick", site), {
    method: "POST",
    headers: { authorization: `Bearer ${secret}` },
    redirect: "error",
  });
  if (!response.ok) throw new Error(`The clock tick returned HTTP ${response.status}.`);
}
