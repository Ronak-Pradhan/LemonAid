# Setup (do this before your first task, about 10 minutes)

## 1. Tools
- **Node 24+**: `node -v`. If lower, install Node 24 LTS from nodejs.org.
- **Netlify CLI 27.17+**: `npm i -g netlify-cli`, then `netlify login` (for `netlify dev` and deploys; `npm run dev` works without it).
- **GitHub CLI**: `gh auth status` should show your own account.

## 2. Repo
```
git clone https://github.com/Ronak-Pradhan/LemonAid.git
cd LemonAid
npm install
cp .env.example .env      # leave keys empty to run everything in mock mode
npm run dev               # http://localhost:5173 (Vite + API on 8787; no Netlify CLI needed)
netlify dev               # http://localhost:8888 (closest to production: Blobs, server routing)
npm test                  # Vitest
npm run check             # lint + typecheck + tests (run before every PR)
```
Pull often: `git checkout main && git pull`, then `git checkout -b <you>/<task>` for new work, or `git rebase main` on your branch.

## 3. Agent skills

**Already in the repo (load automatically in Claude Code):** `.claude/skills/frontend-design` (visual direction) and `.claude/skills/ui-ux-pro-max` (accessibility, forms, states, font pairings; run `python .claude/skills/ui-ux-pro-max/scripts/search.py "<query>" --domain ux`). Codex: read `.claude/skills/*/SKILL.md` yourself before UI work.

**Claude Code plugins Ronak uses (install in Claude Code):**
```
/plugin install superpowers@claude-plugins-official
/plugin install frontend-design@claude-plugins-official
/plugin install playground@claude-plugins-official
/plugin install claude-md-management@claude-plugins-official
/plugin install skill-creator@claude-plugins-official
```
`superpowers` is the important one: TDD, plans, subagent-driven development, code review, debugging. Our plan (`docs/superpowers/plans/2026-12-12-lemonaid-2.md`) is written for it.

**Codex (Daanvir):** in the Codex CLI run `/plugins`, search `superpowers`, Install. In the Codex app: Plugins in the sidebar, Coding, `+` next to Superpowers.

**Sponsor skills (whoever owns that integration):**
- Whop: `npx skills add https://docs.whop.com`
- Netlify: `netlify init` offers to add Netlify's agent skills; accept.

## 4. MCP servers (Claude Code; Codex has the same `codex mcp add`)
```
claude mcp add --transport http -s user string "https://mcp.usestring.ai?login"
claude mcp add --transport http -s user --client-id hackathon-connector --callback-port 45454 bilt https://mcp.bilt.com/mcp
```
Restart Claude Code, then `/mcp`, pick each one, Authenticate. Never paste keys into chat.

## 5. Keys (all optional; missing key = mock mode)
| Env var | Who gets it | Where |
|---|---|---|
| `ANTHROPIC_API_KEY` | Ronak (Claude, the app's model; also set in Netlify site settings) | console.anthropic.com (or `ant auth login` for local tools) |
| `GEMINI_API_KEY`, `OPENAI_API_KEY` | optional alternatives, used only with `LLM_PROVIDER=gemini` or `openai` (or when there is no Anthropic key) | aistudio.google.com, platform.openai.com |
| `BILT_CLIENT_SECRET` | Aneeza (from Ronak, in person) | Bilt track guide PDF |
| `WHOP_API_KEY`, `WHOP_WEBHOOK_SECRET`, `WHOP_CLIENT_ID`, `WHOP_PLAN_ID` | Aneeza | sandbox.whop.com (not whop.com) |
| `STRING_API_KEY` | Daanvir | usestring.ai portal |
| `VITE_GOOGLE_MAPS_KEY` | Swastik | Google Cloud console, Map Tiles API + Maps JavaScript API, restrict to localhost and our Netlify domain |
| `CRON_SECRET` | Daanvir | any random string |

Cloud values go in Netlify site settings (Functions scope), never in the repo.
