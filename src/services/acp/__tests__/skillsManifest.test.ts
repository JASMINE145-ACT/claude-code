import { describe, expect, test } from 'bun:test'
import type { Command } from '../../../types/command.js'
import { buildCcbSkillsManifestFromCommands } from '../skillsManifest.js'

const promptSkill = (overrides: Partial<Command> = {}): Command =>
  ({
    type: 'prompt',
    name: 'quote-helper',
    description: 'Help with quotation workflows',
    progressMessage: 'running',
    contentLength: 1,
    source: 'userSettings',
    loadedFrom: 'skills',
    userInvocable: true,
    isHidden: false,
    getPromptForCommand: async () => [],
    ...overrides,
  }) as Command

describe('buildCcbSkillsManifestFromCommands', () => {
  test('maps user skills to ready manifest entries', async () => {
    const manifest = await buildCcbSkillsManifestFromCommands(
      [promptSkill()],
      'D:/work',
      '2026-06-13T00:00:00.000Z',
    )

    expect(manifest.generatedAt).toBe('2026-06-13T00:00:00.000Z')
    expect(manifest.skills).toEqual([
      {
        id: 'skill:quote-helper',
        name: 'quote-helper',
        displayName: 'quote-helper',
        description: 'Help with quotation workflows',
        source: 'user',
        status: 'ready',
        enabled: true,
        userInvocable: true,
        hidden: false,
      },
    ])
  })

  test('keeps hidden and plugin skills with status/source metadata', async () => {
    const manifest = await buildCcbSkillsManifestFromCommands(
      [
        promptSkill({
          name: 'plugin-skill',
          source: 'plugin',
          loadedFrom: 'plugin',
        }),
        promptSkill({
          name: 'model-only',
          userInvocable: false,
        }),
      ],
      'D:/work',
    )

    expect(
      manifest.skills.map(skill => [skill.name, skill.source, skill.status]),
    ).toEqual([
      ['plugin-skill', 'plugin', 'ready'],
      ['model-only', 'user', 'hidden'],
    ])
    expect(manifest.skills[1]?.reason).toBe('not_user_invocable')
  })
})
