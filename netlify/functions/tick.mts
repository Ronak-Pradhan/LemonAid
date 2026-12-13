// Scheduled clock tick (T10): every 15 minutes, ask the server to close repair
// windows that ran out (72 hours, plus a cold night for heat) and push them to
// open screens. Scheduled functions run only on published deploys; use "Run now"
// in the Netlify UI to try it. The server does the work: this only knocks.
//
// Needs CRON_SECRET in the site's env vars (Functions scope). URL is set by Netlify.

export default async (): Promise<Response> => {
  const origin = process.env.URL;
  const secret = process.env.CRON_SECRET;
  if (!origin || !secret) {
    console.error("tick: URL or CRON_SECRET is not set; skipping.");
    return new Response("Not configured", { status: 500 });
  }
  try {
    const res = await fetch(new URL("/api/cron/tick", origin), {
      method: "POST",
      headers: { authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(25_000), // scheduled functions get 30 s
    });
    const body = await res.text();
    console.log(`tick: ${res.status} ${body.slice(0, 500)}`);
    return new Response(body, { status: res.status });
  } catch (err) {
    console.error("tick: request failed", err);
    return new Response("Tick failed", { status: 502 });
  }
};

export const config = { schedule: "*/15 * * * *" };
