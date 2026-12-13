// Netlify Server entry. Netlify sets PORT; locally `npm run dev` uses 8787.
// Started with listen() (not exported) so WebSockets work; see docs/SETUP.md.
import { createApp } from "./app.ts";
import { hub } from "./lib/realtime.ts";

const port = Number(process.env.PORT) || 8787;
const server = createApp().listen(port, () => {
  console.log(`LemonAid API on http://localhost:${port}`);
});
hub.attach(server);

process.on("SIGTERM", () => {
  hub.closeAll();
  server.close();
});
