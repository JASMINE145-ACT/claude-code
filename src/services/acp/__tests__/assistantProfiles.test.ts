import { describe, expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import {
  buildAssistantClaudeMdContext,
  buildAssistantProfilesManifest,
  consumeNextAssistantProfileId,
  CCB_NEXT_ASSISTANT_PROFILE_FILE,
  deleteAssistantProfile,
  filterCommandsForAssistantProfile,
  filterMcpConfigsForAssistantProfile,
  getAssistantProfile,
  normalizeAssistantProfile,
  normalizeAssistantProfileId,
  resolveAssistantProfileIdFromMeta,
  resolvePresetContextFromMeta,
  saveAssistantProfile,
  validateAssistantProfileReferences,
} from '../assistantProfiles.js'

describe('assistantProfiles', () => {
  test('normalizes profile ids for filesystem storage', () => {
    expect(normalizeAssistantProfileId(' Finance Analysis!! ')).toBe(
      'finance-analysis',
    )
  })

  test('saves, lists, reads, and deletes profiles under config assistants dir', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ccb-assistant-profiles-'))
    const saved = saveAssistantProfile(
      {
        id: 'Finance Analysis',
        name: 'Finance Analysis',
        instructions: { claude_md: 'Finance rules' },
        defaults: {
          model: 'glm-5.1',
          permission_mode: 'plan',
          skills: { enabled: ['quote-helper'] },
          mcp: { enabled: ['quotation'] },
        },
      },
      dir,
    )

    expect(saved.id).toBe('finance-analysis')
    expect(getAssistantProfile('finance-analysis', dir)?.name).toBe(
      'Finance Analysis',
    )
    expect(buildAssistantProfilesManifest(dir).profiles.map(p => p.id)).toEqual(
      ['finance-analysis'],
    )
    expect(
      JSON.parse(
        readFileSync(join(dir, 'assistants', 'finance-analysis.json'), 'utf8'),
      ).instructions.claude_md,
    ).toBe('Finance rules')

    deleteAssistantProfile('finance-analysis', dir)
    expect(getAssistantProfile('finance-analysis', dir)).toBeNull()
  })

  test('ignores invalid profile json in manifest', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ccb-assistant-invalid-'))
    writeFileSync(join(dir, 'settings.json'), '{}', 'utf8')
    saveAssistantProfile({ id: 'ok', name: 'OK' }, dir)
    writeFileSync(join(dir, 'assistants', 'bad.json'), '{ nope', 'utf8')

    expect(buildAssistantProfilesManifest(dir).profiles.map(p => p.id)).toEqual(
      ['ok'],
    )
  })

  test('builds claude md context without touching global CLAUDE.md', () => {
    const profile = normalizeAssistantProfile({
      id: 'report',
      name: 'Report',
      instructions: { claude_md: 'Report-only rules' },
    })!

    expect(buildAssistantClaudeMdContext(profile)?.claudeMd).toBe(
      'Report-only rules',
    )
  })

  test('filters MCP configs to assistant allowlist', () => {
    const profile = normalizeAssistantProfile({
      id: 'quote',
      name: 'Quote',
      defaults: {
        mcp: { enabled: ['quotation'], disabled: ['excel-mcp'] },
      },
    })!
    const configs = filterMcpConfigsForAssistantProfile(
      {
        quotation: { command: 'q' },
        'excel-mcp': { command: 'excel' },
        other: { command: 'other' },
      },
      profile,
    )

    expect(Object.keys(configs)).toEqual(['quotation'])
  })

  test('filters commands to assistant skill allowlist', () => {
    const profile = normalizeAssistantProfile({
      id: 'quote',
      name: 'Quote',
      defaults: {
        skills: { enabled: ['quote-helper'], disabled: ['other'] },
      },
    })!

    expect(
      filterCommandsForAssistantProfile(
        [{ name: 'quote-helper' }, { name: 'other' }, { name: 'commit' }],
        profile,
      ),
    ).toEqual([{ name: 'quote-helper' }])
  })

  test('reports missing skill and MCP references', () => {
    const profile = normalizeAssistantProfile({
      id: 'quote',
      name: 'Quote',
      defaults: {
        skills: { enabled: ['quote-helper', 'missing-skill'] },
        mcp: { enabled: ['quotation', 'missing-mcp'] },
      },
    })!

    const validation = validateAssistantProfileReferences(profile, {
      skills: {
        generatedAt: 'now',
        cwd: '/tmp',
        skills: [
          {
            id: 'skill:quote-helper',
            name: 'quote-helper',
            displayName: 'Quote Helper',
            description: '',
            source: 'user',
            status: 'ready',
            enabled: true,
            userInvocable: true,
            hidden: false,
          },
        ],
      },
      mcp: {
        generated_at: 'now',
        config_dir: '/tmp',
        servers: [
          {
            id: 'ccb-mcp:quotation',
            name: 'quotation',
            enabled: true,
            transport: { type: 'stdio', command: 'node' },
            source: 'user',
            scope: 'user',
            original_json: '{}',
            created_at: 1,
            updated_at: 1,
          },
        ],
      },
    })

    expect(validation.missingSkills).toEqual(['missing-skill'])
    expect(validation.missingMcp).toEqual(['missing-mcp'])
  })

  test('resolves assistant profile id from multiple _meta shapes', () => {
    expect(
      resolveAssistantProfileIdFromMeta({
        ccbAssistantProfileId: 'word-creator',
      }),
    ).toBe('word-creator')
    expect(
      resolveAssistantProfileIdFromMeta({
        preset_assistant_id: 'builtin-word-creator',
      }),
    ).toBe('builtin-word-creator')
    expect(
      resolveAssistantProfileIdFromMeta({
        acp_meta: { ccbAssistantProfileId: 'excel-creator' },
      }),
    ).toBe('excel-creator')
  })

  test('loads profiles by normalized and builtin-prefixed ids', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ccb-assistant-profiles-alias-'))
    saveAssistantProfile(
      {
        id: 'word-creator',
        name: 'Word Creator',
        instructions: { claude_md: 'Word rules' },
      },
      dir,
    )

    expect(getAssistantProfile('builtin-word-creator', dir)?.id).toBe(
      'word-creator',
    )
    expect(getAssistantProfile('Word Creator', dir)?.id).toBe('word-creator')
  })

  test('consumes staged next-session profile handoff file once', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ccb-assistant-pending-'))
    writeFileSync(
      join(dir, CCB_NEXT_ASSISTANT_PROFILE_FILE),
      `${JSON.stringify({
        profile_id: 'word-creator',
        staged_at: new Date().toISOString(),
      })}\n`,
      'utf8',
    )

    expect(consumeNextAssistantProfileId(dir)).toBe('word-creator')
    expect(consumeNextAssistantProfileId(dir)).toBeUndefined()
  })

  test('resolves preset context from _meta fallback shapes', () => {
    expect(
      resolvePresetContextFromMeta({
        preset_context: '# Word helper',
      }),
    ).toBe('# Word helper')
    expect(
      resolvePresetContextFromMeta({
        acp_meta: { preset_rules: '# Excel helper' },
      }),
    ).toBe('# Excel helper')
  })
})
