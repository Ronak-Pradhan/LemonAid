import console from "node:console"
import process from "node:process"
import { setTimeout, clearTimeout } from "node:timers"
// Read-only String search for public discussion and business-review results.
// Requires an authenticated String MCP in Codex. No user accounts or group
// sessions are opened, and no result is treated as verified tenancy evidence.
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'

const sources = [
  ['reddit', 'site:reddit.com/r/NYCapartments'],
  ['facebook', 'site:facebook.com/groups'],
  ['yelp', 'site:yelp.com/biz'],
]

export function searchRequest(address, borough) {
  if (typeof address !== 'string' || address.trim().length < 5 || address.length > 120) {
    throw Error('Enter a valid NYC building address.')
  }
  return sources.map(([source, site]) => ({
    source,
    query: `${site} "${address.trim()}" ${borough || ""} New York apartments`,
    searchType: 'web',
    searchCount: 5,
    safeSearch: true,
  }))
}

export function normalizeResults(groups, checkedAt = new Date().toISOString()) {
  return {
    checkedAt,
    sources: groups.map(({ source, results = [] }) => ({
      source,
      results: results.slice(0, 5).map(result => ({
        title: result.title,
        url: result.url,
        snippet: result.snippet,
        publishedAt: result.timestamp,
      })).filter(result => result.title && result.url),
    })),
  }
}

async function run(address, borough) {
  const child = spawn('codex', ['app-server'], { stdio: ['pipe', 'pipe', 'ignore'] })
  const lines = createInterface({ input: child.stdout })
  const send = message => child.stdin.write(JSON.stringify(message) + '\n')
  let id = 0
  function rpc(method, params) {
    const current = ++id
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => finish(Error(`Timed out at ${method}`)), 45000)
      function finish(error, value) {
        clearTimeout(timeout)
        lines.off('line', onLine)
        lines.off('close', onClose)
        if (error) reject(error)
        else resolve(value)
      }
      function onClose() { finish(Error('Codex closed. Check the String MCP login.')) }
      function onLine(line) {
        let message
        try { message = JSON.parse(line) } catch { return }
        if (message.id !== current || message.method) return
        finish(message.error ? Error(`Could not run ${method}.`) : null, message.result)
      }
      lines.on('line', onLine)
      lines.once('close', onClose)
      send({ id: current, method, params })
    })
  }

  try {
    await rpc('initialize', {
      clientInfo: { name: 'rent_happens_research', version: '1.0' },
      capabilities: { experimentalApi: true },
    })
    send({ method: 'initialized' })
    const { thread } = await rpc('thread/start', {
      ephemeral: true, sandbox: 'read-only', approvalPolicy: 'never',
    })
    const { data } = await rpc('mcpServerStatus/list', {
      threadId: thread.id, serverName: 'string', detail: 'toolsAndAuthOnly',
    })
    if (!data.some(server => server.name === 'string' && server.tools?.web_access_search)) {
      throw Error('String search is unavailable. Check the Codex String login.')
    }

    const groups = await Promise.all(searchRequest(address, borough).map(async request => {
      const response = await rpc('mcpServer/tool/call', {
        threadId: thread.id,
        server: 'string',
        tool: 'web_access_search',
        arguments: { query: request.query, searchType: request.searchType, searchCount: request.searchCount, safeSearch: true },
      })
      if (response.isError) return { source: request.source, results: [] }
      const results = response.structuredContent?.results ?? []
      return { source: request.source, results }
    }))
    console.log(JSON.stringify(normalizeResults(groups), null, 2))
  } finally {
    child.stdin.end()
    child.kill()
  }
}

if (import.meta.main) {
  const [address, borough] = process.argv.slice(2)
  run(address, borough).catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}
