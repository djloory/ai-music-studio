// Settings → MCP: everything for letting AI agents (Claude Code, Claude Desktop, other MCP clients) use the app:
// the address, ready-to-copy set-up commands, the tools and a few rules of the road.
import React, { useEffect, useState } from 'react'
import { baseUrl } from '../../lib/api'
import { copyText } from '../../lib/clipboard'
import { tr } from '../../i18n/tr'

const box: React.CSSProperties = { background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 8, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }
const head: React.CSSProperties = { fontSize: 13, fontWeight: 800, color: 'var(--text-primary)' }
const note: React.CSSProperties = { fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55 }
const code: React.CSSProperties = { fontFamily: 'var(--font-mono, monospace)', fontSize: 11.5, background: 'var(--bg-tertiary)', border: '1px solid var(--border)', borderRadius: 5, padding: '6px 8px', whiteSpace: 'pre-wrap', wordBreak: 'break-all', userSelect: 'all' }

function CopyBlock({ text }: { text: string }): React.ReactElement {
  const [copied, setCopied] = useState(false)
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
      <div style={{ ...code, flex: 1 }}>{text}</div>
      <button className="btn btn-ghost" style={{ fontSize: 11, flexShrink: 0 }}
        onClick={async () => { if (await copyText(text)) { setCopied(true); window.setTimeout(() => setCopied(false), 2500) } }}>
        {copied ? tr('Copied') : tr('Copy')}
      </button>
    </div>
  )
}

export function McpTab(): React.ReactElement {
  const [base, setBase] = useState('')
  const [tools, setTools] = useState<string[] | null>(null)
  const [showTools, setShowTools] = useState(false)

  useEffect(() => { void baseUrl().then(setBase).catch(() => setBase('')) }, [])
  useEffect(() => {
    if (!base) return
    let alive = true
    // the MCP endpoint answers a tools/list call without a session (stateless)
    fetch(`${base}/mcp`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} })
    }).then((r) => r.json()).then((j) => { if (alive) setTools(((j?.result?.tools ?? []) as Array<{ name: string }>).map((t) => t.name).sort()) })
      .catch(() => { if (alive) setTools(null) })
    return () => { alive = false }
  }, [base])

  const url = base ? `${base}/mcp` : 'http://127.0.0.1:38765/mcp'
  const claudeCode = `claude mcp add --transport http --scope user ai-music-studio ${url}`
  const json = JSON.stringify({ mcpServers: { 'ai-music-studio': { type: 'http', url } } }, null, 2)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 680 }}>
      <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--text-primary)' }}>MCP</div>
      <div style={note}>
        {tr('While the app runs with the AI backend, AI agents such as Claude Code can use it through the Model Context Protocol (MCP): make music, split stems, work on the open project and more.')}
      </div>

      <div style={box}>
        <div style={head}>{tr('Status and address')}</div>
        <div style={{ ...note, display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ width: 8, height: 8, borderRadius: 4, background: !base ? 'var(--orange)' : tools === null ? 'var(--yellow)' : 'var(--green)' }} />
          {!base ? tr('Backend offline: the MCP server is not running.')
            : tools === null ? tr('The backend is running, but the MCP server did not answer (reinstall the backend in Settings → AI Engines).')
            : `${tr('MCP server is running')} · ${tools.length} ${tr('tools')}`}
        </div>
        <CopyBlock text={url} />
        <div style={note}>{tr('If the port is taken, the next free one is used; the address is also in %APPDATA%\\desktop\\server.json. The server listens only on 127.0.0.1 (this computer).')}</div>
      </div>

      <div style={box}>
        <div style={head}>{tr('Claude Code')}</div>
        <div style={note}>{tr('Add the app once (then check with: claude mcp list):')}</div>
        <CopyBlock text={claudeCode} />
        <div style={note}>{tr('So that Claude does not ask for every tool: in Claude Code open /permissions → Allow → mcp__ai-music-studio. After an app update start a new Claude session so it loads the new tool list.')}</div>
      </div>

      <div style={box}>
        <div style={head}>{tr('Other MCP clients')}</div>
        <div style={note}>{tr('Clients that support HTTP servers take the address above; clients that use a configuration file take this entry:')}</div>
        <CopyBlock text={json} />
      </div>

      <div style={box}>
        <div style={head}>{tr('Tools')}</div>
        <div style={note}>
          {tr('Music (generate music, LoRAs), stems, Audio → MIDI, mastering, system information and the tools of the open project (app_…: tracks, instruments, effects, notes, clips, automation, export). The project tools work on the project in the app window, so the window must be open. The AI Chat of the app uses them too.')}
        </div>
        {tools && tools.length > 0 && (
          <>
            <div><button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => setShowTools(!showTools)}>{showTools ? tr('Hide the list') : `${tr('Show all')} ${tools.length} ${tr('tools')}`}</button></div>
            {showTools && <div style={{ ...code, userSelect: 'text', maxHeight: 220, overflowY: 'auto' }}>{tools.join('\n')}</div>}
          </>
        )}
      </div>

      <div style={box}>
        <div style={head}>{tr('Safety')}</div>
        <div style={note}>{tr('The tools read the files you give them as paths and change your project. Use the server only with agents you trust. It cannot be reached from other computers.')}</div>
      </div>
    </div>
  )
}
