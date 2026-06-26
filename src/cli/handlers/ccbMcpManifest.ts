/**
 * JSON MCP manifest for AionUI shell — reads CCB-Wanding settings.json
 * and optionally probes live MCP connection health.
 */

import pMap from 'p-map'
import {
  connectToServer,
  fetchToolsForClient,
  getMcpServerConnectionBatchSize,
} from '../../services/mcp/client.js'
import {
  buildMcpManifestFromSettings,
  normalizeMcpServerName,
  parseSettingsMcpServerConfig,
  readCcbSettingsJson,
  type CcbMcpConnectionStatus,
  type CcbMcpManifestTool,
} from '../../services/acp/mcpManifest.js'
import { getClaudeConfigHomeDir } from '../../utils/envUtils.js'
import { gracefulShutdown } from '../../utils/gracefulShutdown.js'
import { enableConfigs } from '../../utils/config.js'

type ManifestOptions = {
  test?: boolean
  serverName?: string
}

async function probeServerHealth(
  name: string,
  config: NonNullable<ReturnType<typeof parseSettingsMcpServerConfig>>,
): Promise<{
  status: CcbMcpConnectionStatus
  message?: string
  tools?: CcbMcpManifestTool[]
}> {
  try {
    const result = await connectToServer(name, config)
    if (result.type === 'connected') {
      const rawTools = await fetchToolsForClient(result)
      const tools: CcbMcpManifestTool[] = await Promise.all(
        rawTools.map(tool => ({
          name: tool.mcpInfo?.toolName ?? tool.name,
          input_schema: tool.inputJSONSchema,
        })),
      )
      return { status: 'connected', tools }
    }
    if (result.type === 'needs-auth') {
      return { status: 'needs-auth', message: 'Needs authentication' }
    }
    return { status: 'error', message: 'Failed to connect' }
  } catch (error) {
    return {
      status: 'error',
      message: error instanceof Error ? error.message : String(error),
    }
  }
}

async function probeServers(serverNames: string[]): Promise<
  Map<
    string,
    {
      status: CcbMcpConnectionStatus
      message?: string
      tools?: CcbMcpManifestTool[]
    }
  >
> {
  const settings = readCcbSettingsJson()
  const disabled = new Set(
    (settings.disabledMcpjsonServers ?? []).map(normalizeMcpServerName),
  )
  const health = new Map<
    string,
    {
      status: CcbMcpConnectionStatus
      message?: string
      tools?: CcbMcpManifestTool[]
    }
  >()

  await pMap(
    serverNames.filter(name => !disabled.has(normalizeMcpServerName(name))),
    async name => {
      const raw = settings.mcpServers?.[name]
      const config = parseSettingsMcpServerConfig(raw)
      if (!config) {
        health.set(name, {
          status: 'error',
          message: 'Invalid MCP configuration',
        })
        return
      }
      health.set(name, await probeServerHealth(name, config))
    },
    { concurrency: getMcpServerConnectionBatchSize() },
  )

  return health
}

export async function ccbMcpManifestHandler(
  options: ManifestOptions = {},
): Promise<void> {
  enableConfigs()
  const configDir = getClaudeConfigHomeDir()
  const settings = readCcbSettingsJson(configDir)
  const allNames = Object.keys(settings.mcpServers ?? {})

  let namesToProbe = allNames
  if (options.serverName) {
    namesToProbe = allNames.filter(
      name => name.toLowerCase() === options.serverName!.toLowerCase(),
    )
    if (namesToProbe.length === 0) {
      process.stderr.write(
        `No MCP server named "${options.serverName}" in settings.json\n`,
      )
      process.exitCode = 1
      return
    }
  }

  const health = options.test ? await probeServers(namesToProbe) : undefined
  const manifest = buildMcpManifestFromSettings(configDir, { health })
  process.stdout.write(`${JSON.stringify(manifest, null, 2)}\n`)
  await gracefulShutdown(0)
}
