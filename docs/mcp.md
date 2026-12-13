# LemonAid repair tools for AI agents (MCP)

Bilt launched a Member MCP for this hackathon (`https://mcp.bilt.com/mcp`): agents can book dining and fitness, read rent and points, freeze a card. There is no maintenance tool yet. LemonAid shows what one would look like, running for real on LemonAid's repair record.

**Bilt's Member MCP could expose this as `file_maintenance_request`, with LemonAid's proof attached.**

## Endpoint

- `https://lemonaid-nyc.netlify.app/mcp`: remote MCP server, Streamable HTTP, stateless (each request is self-contained, so it runs on Netlify Server without sessions).
- Built with the official `@modelcontextprotocol/sdk` (`netlify/server/lib/mcp/tools.ts`, route in `netlify/server/routes/mcp.ts`).
- Limits: 60 requests per minute per IP, 64 KB request body.

## Add it to Claude Code

```
claude mcp add --transport http lemonaid https://lemonaid-nyc.netlify.app/mcp
```

Then ask Claude about a repair (examples below). Locally, run the API and use `http://localhost:<api port>/mcp` (or the Vite dev server's `/mcp`, which proxies to it).

Other clients: any MCP client that speaks Streamable HTTP (no sign-in needed).

## Tools

Every tool acts for the resident.

| Tool | Input | What it does |
|---|---|---|
| `file_repair` | `address`, `unit`, `problem` (the resident's words, any language), `category?`, `lang?` (`en`, `es`, `zh`, `hi`, `bn`), `photo_url?` | Opens a repair record. With a photo link, LemonAid's vision model reads the photo; otherwise Claude classifies the text (keyword match if the AI is down, marked estimated). Returns `issueId`, `tenantUrl`, `status`, `next_step`. |
| `send_repair_notice` | `issueId` | Records that the resident sent the notice: the repair clock starts. Safe to repeat. Returns the clock state. |
| `get_repair_status` | `issueId` | Status, clock, attempts, the latest after-photo check (pass or fail and why), what the resident can do next. Read-only. |
| `confirm_fix` | `issueId`, `still_broken` | The resident's answer after a fix passed the photo check: `false` confirms and closes it, `true` opens the next attempt. Same rules as the screen. |
| `get_proof_package` | `issueId` | The dated proof record (HPD-ready JSON). Read-only. |

## Security

- **The issue id is the resident's capability**, exactly like the tenant link `/issue/<id>`. Ids are 16 random URL-safe characters.
- **The landlord link token never leaves through MCP.** Tool results are built from the resident's view. For a record an agent filed, the tenant page hands the landlord link to the resident once (`POST /api/issues/:id/landlord-link`), the same way the web flow shows it only to the browser that created the record.
- `photo_url` must be a public `https` link to an image: private, loopback and link-local addresses, redirects, other content types and files over 8 MB are refused.
- A record filed from words has no photo of the problem. The tenant page asks the resident to add one (`POST /api/issues/:id/before-photo`), and the landlord's after-photo is refused until it exists, because the photo check compares the two.
- Everything an agent does is labeled: "Filed by an AI agent (MCP)" on the tenant and landlord activity, "Resident, through an AI agent (MCP)" in the proof package timeline.

## Example prompts

- "My kitchen sink has been leaking under the cabinet since Monday. I'm at 260 Ocean Parkway, Brooklyn, NY 11218, apartment 4B. File a repair with LemonAid in Spanish and send the notice."
- "How is my LemonAid repair going? The id is `<issueId>`."
- "The landlord says it's fixed and LemonAid says the fix passed the photo check. I checked and it's still dripping. Tell LemonAid it's still broken."
- "I need proof for HPD. Get my LemonAid proof package and summarize the timeline."

## What Bilt would add

- **Who the resident is.** On Bilt's Member MCP the OAuth token already says who the member is and which lease they hold, so `file_maintenance_request` would not need an address or a capability id, and the confirmation would be the verified resident's (LemonAid's P1 prototype).
- **Who the landlord is.** In a Bilt Alliance building Bilt knows the property manager, so the request could go straight to them instead of a link the resident forwards.
