import { describe, expect, test } from 'bun:test'
import type { AgentDefinition } from '@claude-code-best/builtin-tools/tools/AgentTool/loadAgentsDir.js'
import {
  findAgentDefinitionForProfile,
  shouldRegisterSessionGateHooks,
} from '../sessionGateHooks.js'

describe('sessionGateHooks', () => {
  test('shouldRegisterSessionGateHooks excludes orchestrator', () => {
    expect(shouldRegisterSessionGateHooks('wande-orchestrator')).toBe(false)
    expect(shouldRegisterSessionGateHooks(undefined)).toBe(false)
  })

  test('shouldRegisterSessionGateHooks includes keep-set specialists', () => {
    expect(shouldRegisterSessionGateHooks('quotation-agent')).toBe(true)
    expect(shouldRegisterSessionGateHooks('word-creator')).toBe(true)
  })

  test('findAgentDefinitionForProfile matches normalized id', () => {
    const agents = [
      {
        agentType: 'quotation-agent',
        whenToUse: 'test',
        hooks: { Stop: [{ hooks: [{ type: 'command', command: 'echo' }] }] },
      },
    ] as AgentDefinition[]
    const found = findAgentDefinitionForProfile(agents, 'Quotation-Agent')
    expect(found?.agentType).toBe('quotation-agent')
    expect(found?.hooks?.Stop?.length).toBe(1)
  })
})
