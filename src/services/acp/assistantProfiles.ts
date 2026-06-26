import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { basename, join } from 'node:path'
import { getClaudeConfigHomeDir } from '../../utils/envUtils.js'
import {
  buildMcpManifestFromSettings,
  normalizeMcpServerName,
  type CcbMcpManifest,
} from './mcpManifest.js'
import type { CcbSkillsManifest } from './skillsManifest.js'

export type CcbAssistantProfileSource = 'user' | 'bundled' | 'imported'

export type CcbAssistantProfile = {
  schema_version: 1
  id: string
  name: string
  description?: string
  avatar?: string
  enabled: boolean
  source: CcbAssistantProfileSource
  created_at: string
  updated_at: string
  instructions: {
    system_prompt?: string
    claude_md?: string
  }
  recommended_prompts: string[]
  defaults: {
    model?: string | null
    permission_mode?: string | null
    skills: {
      enabled: string[]
      disabled: string[]
    }
    mcp: {
      enabled: string[]
      disabled: string[]
    }
  }
}

export type CcbAssistantProfilesManifest = {
  generated_at: string
  config_dir: string
  profiles: CcbAssistantProfile[]
}

export type CcbAssistantProfileValidation = {
  profile: CcbAssistantProfile
  missingSkills: string[]
  missingMcp: string[]
}

export function assistantsDir(configDir = getClaudeConfigHomeDir()): string {
  return join(configDir, 'assistants')
}

export function normalizeAssistantProfileId(id: string): string {
  return id
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function profilePath(id: string, configDir = getClaudeConfigHomeDir()): string {
  const safeId = normalizeAssistantProfileId(id)
  if (!safeId) throw new Error('Invalid assistant profile id')
  return join(assistantsDir(configDir), `${safeId}.json`)
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : []
}

export function normalizeAssistantProfile(
  value: unknown,
  now = new Date().toISOString(),
): CcbAssistantProfile | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  const id = normalizeAssistantProfileId(String(raw.id ?? ''))
  const name = typeof raw.name === 'string' ? raw.name.trim() : ''
  if (!id || !name) return null

  const instructions =
    raw.instructions && typeof raw.instructions === 'object'
      ? (raw.instructions as Record<string, unknown>)
      : {}
  const defaults =
    raw.defaults && typeof raw.defaults === 'object'
      ? (raw.defaults as Record<string, unknown>)
      : {}
  const skills =
    defaults.skills && typeof defaults.skills === 'object'
      ? (defaults.skills as Record<string, unknown>)
      : {}
  const mcp =
    defaults.mcp && typeof defaults.mcp === 'object'
      ? (defaults.mcp as Record<string, unknown>)
      : {}
  const source =
    raw.source === 'bundled' || raw.source === 'imported' ? raw.source : 'user'

  return {
    schema_version: 1,
    id,
    name,
    ...(typeof raw.description === 'string' && raw.description.trim()
      ? { description: raw.description.trim() }
      : {}),
    ...(typeof raw.avatar === 'string' && raw.avatar.trim()
      ? { avatar: raw.avatar.trim() }
      : {}),
    enabled: raw.enabled !== false,
    source,
    created_at: typeof raw.created_at === 'string' ? raw.created_at : now,
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : now,
    instructions: {
      ...(typeof instructions.system_prompt === 'string' &&
      instructions.system_prompt.trim()
        ? { system_prompt: instructions.system_prompt }
        : {}),
      ...(typeof instructions.claude_md === 'string' &&
      instructions.claude_md.trim()
        ? { claude_md: instructions.claude_md }
        : {}),
    },
    recommended_prompts: stringArray(raw.recommended_prompts),
    defaults: {
      model:
        typeof defaults.model === 'string' && defaults.model.trim()
          ? defaults.model.trim()
          : null,
      permission_mode:
        typeof defaults.permission_mode === 'string' &&
        defaults.permission_mode.trim()
          ? defaults.permission_mode.trim()
          : null,
      skills: {
        enabled: stringArray(skills.enabled),
        disabled: stringArray(skills.disabled),
      },
      mcp: {
        enabled: stringArray(mcp.enabled),
        disabled: stringArray(mcp.disabled),
      },
    },
  }
}

export function listAssistantProfiles(
  configDir = getClaudeConfigHomeDir(),
): CcbAssistantProfile[] {
  let entries: string[] = []
  try {
    entries = readdirSync(assistantsDir(configDir))
  } catch {
    return []
  }

  const profiles: CcbAssistantProfile[] = []
  for (const entry of entries) {
    if (!entry.endsWith('.json')) continue
    try {
      const raw = JSON.parse(
        readFileSync(join(assistantsDir(configDir), entry), 'utf8').replace(
          /^\uFEFF/,
          '',
        ),
      )
      const profile = normalizeAssistantProfile(raw)
      if (profile) profiles.push(profile)
    } catch {
      // Ignore broken profiles in the manifest; a future diagnostics command can report them.
    }
  }

  return profiles.sort((a, b) => a.name.localeCompare(b.name))
}

export function buildAssistantProfilesManifest(
  configDir = getClaudeConfigHomeDir(),
): CcbAssistantProfilesManifest {
  return {
    generated_at: new Date().toISOString(),
    config_dir: configDir,
    profiles: listAssistantProfiles(configDir),
  }
}

export function resolveAssistantProfileIdFromMeta(
  meta: Record<string, unknown> | null | undefined,
): string | undefined {
  if (!meta) return undefined

  const directCandidates = [
    meta.ccbAssistantProfileId,
    meta.ccb_assistant_profile_id,
    meta.preset_assistant_id,
  ]
  for (const candidate of directCandidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim()
    }
  }

  const acpMeta = meta.acp_meta
  if (acpMeta && typeof acpMeta === 'object') {
    const nested = acpMeta as Record<string, unknown>
    if (
      typeof nested.ccbAssistantProfileId === 'string' &&
      nested.ccbAssistantProfileId.trim()
    ) {
      return nested.ccbAssistantProfileId.trim()
    }
    if (
      typeof nested.preset_assistant_id === 'string' &&
      nested.preset_assistant_id.trim()
    ) {
      return nested.preset_assistant_id.trim()
    }
  }

  const claudeCode = meta.claudeCode
  if (claudeCode && typeof claudeCode === 'object') {
    const options = (claudeCode as Record<string, unknown>).options
    if (options && typeof options === 'object') {
      const optionRecord = options as Record<string, unknown>
      if (
        typeof optionRecord.ccbAssistantProfileId === 'string' &&
        optionRecord.ccbAssistantProfileId.trim()
      ) {
        return optionRecord.ccbAssistantProfileId.trim()
      }
      if (
        typeof optionRecord.preset_assistant_id === 'string' &&
        optionRecord.preset_assistant_id.trim()
      ) {
        return optionRecord.preset_assistant_id.trim()
      }
    }
  }

  return undefined
}

export const CCB_NEXT_ASSISTANT_PROFILE_FILE =
  '.aionui-next-assistant-profile.json' as const

const MAX_PENDING_PROFILE_AGE_MS = 60_000

function readNextAssistantProfileHandoff(
  configDir = getClaudeConfigHomeDir(),
): string | undefined {
  const filePath = join(configDir, CCB_NEXT_ASSISTANT_PROFILE_FILE)
  if (!existsSync(filePath)) {
    return undefined
  }
  try {
    const raw = JSON.parse(
      readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''),
    ) as { profile_id?: string; staged_at?: string }
    if (typeof raw.profile_id !== 'string' || !raw.profile_id.trim()) {
      return undefined
    }
    const stagedAt = Date.parse(String(raw.staged_at ?? ''))
    if (
      !Number.isFinite(stagedAt) ||
      Date.now() - stagedAt > MAX_PENDING_PROFILE_AGE_MS
    ) {
      return undefined
    }
    return raw.profile_id.trim()
  } catch {
    return undefined
  }
}

/** Read staged profile id without consuming (session reuse / fingerprint checks). */
export function peekNextAssistantProfileId(
  configDir = getClaudeConfigHomeDir(),
): string | undefined {
  return readNextAssistantProfileHandoff(configDir)
}

/** Consumes AionUI handoff file written immediately before ACP warmup. */
export function consumeNextAssistantProfileId(
  configDir = getClaudeConfigHomeDir(),
): string | undefined {
  const filePath = join(configDir, CCB_NEXT_ASSISTANT_PROFILE_FILE)
  const profileId = readNextAssistantProfileHandoff(configDir)
  if (!profileId) {
    return undefined
  }
  try {
    rmSync(filePath, { force: true })
  } catch {
    // ignore cleanup failure
  }
  return profileId
}

export function resolvePresetContextFromMeta(
  meta: Record<string, unknown> | null | undefined,
): string | undefined {
  if (!meta) return undefined

  for (const key of ['preset_context', 'preset_rules'] as const) {
    const value = meta[key]
    if (typeof value === 'string' && value.trim()) {
      return value.trim()
    }
  }

  const acpMeta = meta.acp_meta
  if (acpMeta && typeof acpMeta === 'object') {
    const nested = acpMeta as Record<string, unknown>
    for (const key of ['preset_context', 'preset_rules'] as const) {
      const value = nested[key]
      if (typeof value === 'string' && value.trim()) {
        return value.trim()
      }
    }
  }

  return undefined
}

function assistantProfileLookupCandidates(id: string): string[] {
  const trimmed = id.trim()
  const normalized = normalizeAssistantProfileId(trimmed)
  const stripped = trimmed.replace(/^builtin-/i, '')
  const strippedNormalized = normalizeAssistantProfileId(stripped)
  return [
    ...new Set(
      [trimmed, normalized, stripped, strippedNormalized].filter(Boolean),
    ),
  ]
}

export function getAssistantProfile(
  id: string,
  configDir = getClaudeConfigHomeDir(),
): CcbAssistantProfile | null {
  for (const candidate of assistantProfileLookupCandidates(id)) {
    try {
      const raw = JSON.parse(
        readFileSync(profilePath(candidate, configDir), 'utf8'),
      )
      const profile = normalizeAssistantProfile(raw)
      if (profile) return profile
    } catch {
      // try next alias
    }
  }
  return null
}

export function saveAssistantProfile(
  profileLike: unknown,
  configDir = getClaudeConfigHomeDir(),
): CcbAssistantProfile {
  const now = new Date().toISOString()
  const existing =
    typeof profileLike === 'object' && profileLike
      ? getAssistantProfile(
          String((profileLike as Record<string, unknown>).id ?? ''),
          configDir,
        )
      : null
  const profile = normalizeAssistantProfile(
    {
      ...(typeof profileLike === 'object' && profileLike ? profileLike : {}),
      created_at:
        existing?.created_at ??
        (typeof profileLike === 'object' && profileLike
          ? (profileLike as Record<string, unknown>).created_at
          : undefined),
      updated_at: now,
    },
    now,
  )
  if (!profile) throw new Error('Invalid assistant profile')
  mkdirSync(assistantsDir(configDir), { recursive: true })
  writeFileSync(
    profilePath(profile.id, configDir),
    `${JSON.stringify(profile, null, 2)}\n`,
    'utf8',
  )
  return profile
}

export function deleteAssistantProfile(
  id: string,
  configDir = getClaudeConfigHomeDir(),
): void {
  rmSync(profilePath(id, configDir), { force: true })
}

export function buildAssistantInstructionText(
  profile: CcbAssistantProfile,
): string | undefined {
  const parts = [
    profile.instructions.system_prompt,
    profile.instructions.claude_md,
  ].filter((part): part is string => Boolean(part?.trim()))
  return parts.length ? parts.join('\n\n') : undefined
}

export function buildAssistantClaudeMdContext(
  profile: CcbAssistantProfile,
): { [k: string]: string } | undefined {
  const claudeMd = profile.instructions.claude_md?.trim()
  if (!claudeMd) return {}
  return {
    claudeMd,
    currentDate: `Today's date is ${new Date().toISOString().slice(0, 10)}.`,
  }
}

export function validateAssistantProfileReferences(
  profile: CcbAssistantProfile,
  manifests: {
    skills?: CcbSkillsManifest
    mcp?: CcbMcpManifest
  },
): CcbAssistantProfileValidation {
  const skillNames = new Set(
    (manifests.skills?.skills ?? []).map(skill => skill.name.toLowerCase()),
  )
  const mcpNames = new Set(
    (manifests.mcp?.servers ?? []).map(server =>
      normalizeMcpServerName(server.name),
    ),
  )
  return {
    profile,
    missingSkills: profile.defaults.skills.enabled.filter(
      name => !skillNames.has(name.toLowerCase()),
    ),
    missingMcp: profile.defaults.mcp.enabled.filter(
      name => !mcpNames.has(normalizeMcpServerName(name)),
    ),
  }
}

export function filterMcpConfigsForAssistantProfile<T>(
  configs: Record<string, T>,
  profile: CcbAssistantProfile | null,
): Record<string, T> {
  if (!profile) return configs
  const enabled = new Set(
    profile.defaults.mcp.enabled.map(name => normalizeMcpServerName(name)),
  )
  if (enabled.size === 0) return {}
  const disabled = new Set(
    profile.defaults.mcp.disabled.map(name => normalizeMcpServerName(name)),
  )
  return Object.fromEntries(
    Object.entries(configs).filter(([name]) => {
      const normalized = normalizeMcpServerName(name)
      return enabled.has(normalized) && !disabled.has(normalized)
    }),
  )
}

export function filterCommandsForAssistantProfile<T extends { name?: string }>(
  commands: T[],
  profile: CcbAssistantProfile | null,
): T[] {
  if (!profile) return commands
  const enabled = new Set(
    profile.defaults.skills.enabled.map(name => name.toLowerCase()),
  )
  if (enabled.size === 0) {
    return commands.filter(command => command.name === undefined)
  }
  const disabled = new Set(
    profile.defaults.skills.disabled.map(name => name.toLowerCase()),
  )
  return commands.filter(command => {
    if (!command.name) return true
    const name = basename(command.name).toLowerCase()
    return enabled.has(name) && !disabled.has(name)
  })
}
