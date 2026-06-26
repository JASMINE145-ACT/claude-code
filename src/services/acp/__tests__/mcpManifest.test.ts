import { describe, expect, test } from 'bun:test'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import {
  buildMcpManifestFromSettings,
  ccbMcpServerId,
  loadMcpConfigsFromSettings,
  normalizeMcpServerName,
  parseSettingsMcpServerConfig,
} from '../mcpManifest.js'

describe('mcpManifest', () => {
  test('parseSettingsMcpServerConfig infers stdio from command', () => {
    const config = parseSettingsMcpServerConfig({
      command: 'node',
      args: ['server.js'],
    })
    expect(config?.type).toBe('stdio')
    expect(config?.scope).toBe('user')
  })

  test('buildMcpManifestFromSettings marks disabled servers', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ccb-mcp-manifest-'))
    writeFileSync(
      join(dir, 'settings.json'),
      JSON.stringify({
        mcpServers: {
          quotation: { type: 'stdio', command: 'node', args: ['q.js'] },
          exa: { type: 'http', url: 'https://example.com/mcp' },
        },
        disabledMcpjsonServers: ['exa'],
      }),
      'utf8',
    )

    const manifest = buildMcpManifestFromSettings(dir)
    const byName = Object.fromEntries(manifest.servers.map(s => [s.name, s]))

    expect(byName.quotation?.enabled).toBe(true)
    expect(byName.exa?.enabled).toBe(false)
    expect(byName.quotation?.reserved).toBe(true)
    expect(byName.quotation?.id).toBe(ccbMcpServerId('quotation'))
  })

  test('loadMcpConfigsFromSettings skips disabled servers for ACP sessions', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ccb-mcp-load-'))
    writeFileSync(
      join(dir, 'settings.json'),
      JSON.stringify({
        mcpServers: {
          active: { type: 'stdio', command: 'node', args: ['a.js'] },
          paused: { type: 'stdio', command: 'node', args: ['p.js'] },
        },
        disabledMcpjsonServers: ['paused'],
      }),
      'utf8',
    )

    const configs = loadMcpConfigsFromSettings(dir)
    expect(Object.keys(configs)).toEqual(['active'])
  })

  test('normalizeMcpServerName lowercases trimmed names', () => {
    expect(normalizeMcpServerName('  Quotation ')).toBe('quotation')
  })
})
