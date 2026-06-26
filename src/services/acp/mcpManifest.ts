import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { McpServerConfigSchema } from '../mcp/types.js'
import type { ScopedMcpServerConfig } from '@claude-code-best/mcp-client'
import { getClaudeConfigHomeDir } from '../../utils/envUtils.js'

export type CcbMcpManifestSource =
  | 'user'
  | 'bundled'
  | 'plugin'
  | 'project'
  | 'extension'

export type CcbMcpConnectionStatus =
  | 'connected'
  | 'disconnected'
  | 'needs-auth'
  | 'error'

export type CcbMcpManifestTool = {
  name: string
  description?: string
  input_schema?: unknown
}

export type CcbMcpManifestTransport =
  | {
      type: 'stdio'
      command: string
      args?: string[]
      env?: Record<string, string>
    }
  | { type: 'sse'; url: string; headers?: Record<string, string> }
  | { type: 'http'; url: string; headers?: Record<string, string> }
  | { type: 'streamable_http'; url: string; headers?: Record<string, string> }

export type CcbMcpManifestServer = {
  id: string
  name: string
  description?: string
  enabled: boolean
  transport: CcbMcpManifestTransport
  source: CcbMcpManifestSource
  scope: 'user'
  status?: CcbMcpConnectionStatus
  statusMessage?: string
  tools?: CcbMcpManifestTool[]
  original_json: string
  reserved?: boolean
  created_at: number
  updated_at: number
}

export type CcbMcpManifest = {
  generated_at: string
  config_dir: string
  servers: CcbMcpManifestServer[]
}

export type CcbSettingsJson = {
  mcpServers?: Record<string, unknown>
  disabledMcpjsonServers?: string[]
  [key: string]: unknown
}

/** Names owned by CCB-Wanding install — UI treats as built-in / reserved. */
export const CCB_RESERVED_MCP_NAMES = new Set([
  'quotation',
  'accurate',
  'excel-mcp',
  'guide_mcp',
  'aionui-image-generation',
])

export function normalizeMcpServerName(name: string): string {
  return name.trim().toLowerCase()
}

export function ccbMcpServerId(name: string): string {
  return `ccb-mcp:${normalizeMcpServerName(name) || name.trim()}`
}

export function parseSettingsMcpServerConfig(
  value: unknown,
): ScopedMcpServerConfig | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  const explicitType =
    raw.type ??
    (typeof raw.command === 'string' ? 'stdio' : undefined) ??
    (typeof raw.url === 'string' ? 'http' : undefined)
  const result = McpServerConfigSchema().safeParse({
    ...raw,
    type: explicitType,
  })
  if (!result.success) return null
  return {
    ...result.data,
    scope: 'user',
  } as ScopedMcpServerConfig
}

export function readCcbSettingsJson(
  configDir = getClaudeConfigHomeDir(),
): CcbSettingsJson {
  try {
    const settingsPath = join(configDir, 'settings.json')
    const raw = readFileSync(settingsPath, 'utf8').replace(/^\uFEFF/, '')
    return JSON.parse(raw) as CcbSettingsJson
  } catch {
    return {}
  }
}

export function scopedConfigToTransport(
  config: ScopedMcpServerConfig,
): CcbMcpManifestTransport | null {
  if (config.type === 'sse') {
    return {
      type: 'sse',
      url: config.url,
      ...(config.headers ? { headers: config.headers } : {}),
    }
  }
  if (config.type === 'http') {
    return {
      type: 'http',
      url: config.url,
      ...(config.headers ? { headers: config.headers } : {}),
    }
  }
  if (!config.type || config.type === 'stdio') {
    const stdio = config as {
      command: string
      args?: string[]
      env?: Record<string, string>
    }
    return {
      type: 'stdio',
      command: stdio.command,
      ...(stdio.args?.length ? { args: stdio.args } : {}),
      ...(stdio.env && Object.keys(stdio.env).length ? { env: stdio.env } : {}),
    }
  }
  return null
}

function isServerDisabled(name: string, settings: CcbSettingsJson): boolean {
  const disabled = settings.disabledMcpjsonServers ?? []
  const normalized = normalizeMcpServerName(name)
  return disabled.some(entry => normalizeMcpServerName(entry) === normalized)
}

export function buildMcpManifestFromSettings(
  configDir = getClaudeConfigHomeDir(),
  options?: {
    health?: Map<
      string,
      {
        status: CcbMcpConnectionStatus
        message?: string
        tools?: CcbMcpManifestTool[]
      }
    >
  },
): CcbMcpManifest {
  const settings = readCcbSettingsJson(configDir)
  const now = Date.now()
  const servers: CcbMcpManifestServer[] = []

  for (const [name, value] of Object.entries(settings.mcpServers ?? {})) {
    const config = parseSettingsMcpServerConfig(value)
    if (!config) continue

    const transport = scopedConfigToTransport(config)
    if (!transport) continue

    const raw = value as Record<string, unknown>
    const description =
      typeof raw.description === 'string' ? raw.description : undefined
    const health = options?.health?.get(name)

    servers.push({
      id: ccbMcpServerId(name),
      name,
      description,
      enabled: !isServerDisabled(name, settings),
      transport,
      source: 'user',
      scope: 'user',
      status: health?.status,
      statusMessage: health?.message,
      tools: health?.tools,
      original_json: JSON.stringify(value, null, 2),
      reserved: CCB_RESERVED_MCP_NAMES.has(normalizeMcpServerName(name)),
      created_at: now,
      updated_at: now,
    })
  }

  servers.sort((a, b) => a.name.localeCompare(b.name))

  return {
    generated_at: new Date().toISOString(),
    config_dir: configDir,
    servers,
  }
}

export function loadMcpConfigsFromSettings(
  configDir = getClaudeConfigHomeDir(),
): Record<string, ScopedMcpServerConfig> {
  const settings = readCcbSettingsJson(configDir)
  const mcpConfigs: Record<string, ScopedMcpServerConfig> = {}

  for (const [name, value] of Object.entries(settings.mcpServers ?? {})) {
    if (isServerDisabled(name, settings)) continue
    const config = parseSettingsMcpServerConfig(value)
    if (config) mcpConfigs[name] = config
  }

  return mcpConfigs
}
