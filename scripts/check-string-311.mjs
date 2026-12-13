import console from "node:console"
import process from "node:process"
import { setTimeout, clearTimeout } from "node:timers"
// Local, opt-in String capability check. Requires Node 24+ and a signed-in
// "string" MCP in Codex. Run with: node scripts/check-string-311.mjs
// Never pass a tenant record, user-provided URL, or arbitrary browser steps.
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'

const article = 'https://portal.311.nyc.gov/article/?kanumber=KA-01074'

// Restrict clicks to the two public article expanders. Opening the report
// link itself can create a city-side draft, even without filling in fields.
function expand(panel, content) {
  const selector = 'button[data-target="#' + panel + '"][aria-controls="' + panel + '"]:not([type="submit"])'
  return [
    { type: 'wait', selector, timeout: 8000 },
    { type: 'click', selector },
    { type: 'wait', selector: '#' + panel + ' ' + content, timeout: 8000 },
  ]
}

export function browserRequest() {
  return {
    url: article,
    format: 'markdown',
    actions: [
      ...expand('collapse20', '#Section3 li'),
      ...expand('collapse50', '#Section9 p'),
    ],
  }
}

export function verifyArticle(result) {
  const data = result?.structuredContent
  if (result?.isError || data?.statusCode !== 200 || data.finalUrl !== article) {
    throw Error('String did not return the expected NYC311 article. Check access, quota and redirects.')
  }
  const expected = browserRequest().actions
  const steps = data.steps
  if (data.partial || !Array.isArray(steps) || steps.length !== expected.length ||
      !expected.every(({ type }, i) => steps[i]?.index === i && steps[i].type === type && steps[i].ok === true)) {
    throw Error('String did not complete both guidance panels. Check the public article layout.')
  }

  // Other sections also mention plumbing. Check the apartment section in isolation.
  const body = typeof data.body === 'string' ? data.body.replaceAll('\r', '') : ''
  const sections = body.split(/^#### /m)
  const apartment = sections.find(s => s.startsWith('Apartment Maintenance Complaint\n'))
  const followUp = sections.find(s => s.startsWith('What Happens Next\n'))
  if (!apartment || !/plumbing fixtures/i.test(apartment) || !/contact information/i.test(apartment) ||
      !followUp || !/\bHPD\b/.test(followUp)) {
    throw Error('Could not verify apartment plumbing, contact requirements and HPD follow-up.')
  }

  // Return measurements only. Never log provider headers, links from the page or raw HTML.
  return {
    source: article,
    checkedAt: new Date().toISOString(),
    verified: ['apartment plumbing', 'contact requirements', 'HPD follow-up'],
    steps: steps.map(({ type, durationMs, settleTimedOut }) => ({
      type, durationMs, ...(settleTimedOut ? { warning: 'settle timeout' } : {}),
    })),
  }
}

// Use the local MCP client as-is. No credential extraction or model turn.
async function run() {
  const child = spawn('codex', ['app-server'], { stdio: ['pipe', 'pipe', 'ignore'] })
  const lines = createInterface({ input: child.stdout })
  const send = message => child.stdin.write(JSON.stringify(message) + '\n')
  let id = 0
  async function rpc(method, params) {
    const current = ++id
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => finish(Error('Timed out at ' + method)), 45000)
      function finish(error, value) {
        clearTimeout(timeout)
        lines.off('line', onLine)
        lines.off('close', onClose)
        if (error) reject(error)
        else resolve(value)
      }
      function onClose() { finish(Error('Codex closed. Check the Codex CLI and String login.')) }
      function onLine(line) {
        let msg
        try { msg = JSON.parse(line) } catch { return }
        if (msg.id !== current || msg.method) return
        finish(msg.error ? Error('Could not run ' + method + '. Check String login.') : null, msg.result)
      }
      lines.on('line', onLine)
      lines.once('close', onClose)
      send({ id: current, method, params })
    })
  }
  child.on('error', () => lines.close())
  child.stdin.on('error', () => lines.close())
  try {
    await rpc('initialize', {
      clientInfo: { name: 'lemonaid_check', version: '1.0' },
      capabilities: { experimentalApi: true },
    })
    send({ method: 'initialized' })
    const { thread } = await rpc('thread/start', {
      ephemeral: true, sandbox: 'read-only', approvalPolicy: 'never',
    })
    const { data } = await rpc('mcpServerStatus/list', {
      threadId: thread.id, serverName: 'string', detail: 'toolsAndAuthOnly',
    })
    if (!data.some(s => s.name === 'string' && s.tools?.web_access_interact)) {
      throw Error('String browser actions unavailable. Check codex mcp login string.')
    }
    const start = Date.now()
    const result = await rpc('mcpServer/tool/call', {
      threadId: thread.id, server: 'string', tool: 'web_access_interact', arguments: browserRequest(),
    })
    console.log(JSON.stringify({ elapsedMs: Date.now() - start, ...verifyArticle(result) }, null, 2))
  } finally {
    child.stdin.end()
    child.kill()
  }
}

if (import.meta.main) {
  run().catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}
