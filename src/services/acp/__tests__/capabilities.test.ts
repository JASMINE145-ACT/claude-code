import { describe, expect, test } from 'bun:test'
import {
  buildAvailableCommandsUpdatePayload,
  buildCcbCapabilities,
} from '../capabilities.js'
import type { Command } from '../../../types/command.js'

const promptCommand = (overrides: Partial<Command> = {}): Command =>
  ({
    type: 'prompt',
    name: 'commit',
    description: 'Create a git commit',
    progressMessage: 'committing',
    contentLength: 1,
    source: 'builtin',
    userInvocable: true,
    isHidden: false,
    getPromptForCommand: async () => [],
    ...overrides,
  }) as Command

const localCommand = (overrides: Partial<Command> = {}): Command =>
  ({
    type: 'local',
    name: 'compact',
    description: 'Compact conversation',
    supportsNonInteractive: true,
    load: async () => ({ call: async () => ({ type: 'skip' }) }),
    userInvocable: true,
    isHidden: false,
    ...overrides,
  }) as Command

const localJsxCommand = (overrides: Partial<Command> = {}): Command =>
  ({
    type: 'local-jsx',
    name: 'config',
    description: 'Open config panel',
    load: async () => ({ call: async () => null }),
    userInvocable: true,
    isHidden: false,
    ...overrides,
  }) as Command

describe('buildCcbCapabilities', () => {
  test('maps prompt and local commands to ready', () => {
    const capabilities = buildCcbCapabilities([promptCommand(), localCommand()])

    expect(capabilities.map(cap => [cap.commandName, cap.status])).toEqual([
      ['commit', 'ready'],
      ['compact', 'ready'],
    ])
  })

  test('maps local-jsx to needs_mapping with renderer reason', () => {
    const [capability] = buildCcbCapabilities([localJsxCommand()])

    expect(capability.status).toBe('needs_mapping')
    expect(capability.execution).toBe('backend_local_jsx')
    expect(capability.reason).toBe('requires_renderer_ui')
  })

  test('keeps hidden and non-invocable commands in manifest only', () => {
    const capabilities = buildCcbCapabilities([
      promptCommand({
        name: 'hidden-skill',
        isHidden: true,
      }),
      promptCommand({
        name: 'model-only',
        userInvocable: false,
      }),
    ])

    expect(capabilities.every(cap => cap.status === 'hidden')).toBe(true)
  })
})

describe('buildAvailableCommandsUpdatePayload', () => {
  test('includes user-visible ready and needs_mapping commands with capability meta', () => {
    const payload = buildAvailableCommandsUpdatePayload([
      promptCommand(),
      localCommand(),
      localJsxCommand(),
      promptCommand({
        name: 'hidden-skill',
        isHidden: true,
      }),
    ])

    expect(payload.availableCommands.map(cmd => cmd.name)).toEqual([
      'commit',
      'compact',
      'config',
    ])
    expect(payload.availableCommands[2]?._meta?.capability.status).toBe(
      'needs_mapping',
    )
    expect(payload._meta.capabilities).toHaveLength(4)
  })
})
