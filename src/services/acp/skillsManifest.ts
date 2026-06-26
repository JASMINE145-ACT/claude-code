import { stat } from 'fs/promises'
import type { Command, PromptCommand } from '../../types/command.js'
import { getCommandName, isCommandEnabled } from '../../types/command.js'
import { getSkillToolCommands } from '../../commands.js'

export type CcbSkillSource =
  | 'bundled'
  | 'user'
  | 'project'
  | 'plugin'
  | 'managed'
  | 'mcp'
  | 'legacy_commands'
  | 'unknown'

export type CcbSkillStatus = 'ready' | 'hidden' | 'disabled'

export type CcbSkillManifestItem = {
  id: string
  name: string
  displayName: string
  description: string
  source: CcbSkillSource
  location?: string
  status: CcbSkillStatus
  enabled: boolean
  userInvocable: boolean
  hidden: boolean
  whenToUse?: string
  version?: string
  updatedAt?: string
  reason?: string
}

export type CcbSkillsManifest = {
  generatedAt: string
  cwd: string
  skills: CcbSkillManifestItem[]
}

type SkillCommand = Command & PromptCommand

function isSkillCommand(command: Command): command is SkillCommand {
  return command.type === 'prompt'
}

function resolveSkillSource(command: SkillCommand): CcbSkillSource {
  switch (command.loadedFrom) {
    case 'bundled':
      return 'bundled'
    case 'skills':
      if (command.source === 'userSettings') return 'user'
      if (command.source === 'projectSettings') return 'project'
      if (command.source === 'policySettings') return 'managed'
      return 'unknown'
    case 'plugin':
      return 'plugin'
    case 'managed':
      return 'managed'
    case 'mcp':
      return 'mcp'
    case 'commands_DEPRECATED':
      return 'legacy_commands'
    default:
      return command.source === 'bundled' ? 'bundled' : 'unknown'
  }
}

function resolveSkillStatus(command: Command): CcbSkillStatus {
  if (!isCommandEnabled(command)) return 'disabled'
  if (command.isHidden || command.userInvocable === false) return 'hidden'
  return 'ready'
}

async function getUpdatedAt(
  location: string | undefined,
): Promise<string | undefined> {
  if (!location) return undefined
  try {
    const info = await stat(location)
    return info.mtime.toISOString()
  } catch {
    return undefined
  }
}

export async function buildCcbSkillsManifestFromCommands(
  commands: readonly Command[],
  cwd: string,
  generatedAt = new Date().toISOString(),
): Promise<CcbSkillsManifest> {
  const skills = await Promise.all(
    commands.filter(isSkillCommand).map(async command => {
      const name = getCommandName(command)
      const status = resolveSkillStatus(command)
      const location = command.skillRoot
      const updatedAt = await getUpdatedAt(location)
      return {
        id: `skill:${name}`,
        name,
        displayName: command.userFacingName?.() ?? name,
        description: command.description,
        source: resolveSkillSource(command),
        ...(location ? { location } : {}),
        status,
        enabled: status !== 'disabled',
        userInvocable: command.userInvocable !== false,
        hidden: command.isHidden ?? false,
        ...(command.whenToUse ? { whenToUse: command.whenToUse } : {}),
        ...(command.version ? { version: command.version } : {}),
        ...(updatedAt ? { updatedAt } : {}),
        ...(status === 'hidden'
          ? { reason: command.isHidden ? 'hidden' : 'not_user_invocable' }
          : {}),
      } satisfies CcbSkillManifestItem
    }),
  )

  return { generatedAt, cwd, skills }
}

export async function buildCcbSkillsManifest(
  cwd: string,
): Promise<CcbSkillsManifest> {
  const skills = await getSkillToolCommands(cwd)
  return buildCcbSkillsManifestFromCommands(skills, cwd)
}
