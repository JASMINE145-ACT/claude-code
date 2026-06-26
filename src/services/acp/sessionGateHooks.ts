import type { AgentDefinition } from '@claude-code-best/builtin-tools/tools/AgentTool/loadAgentsDir.js'
import { setMainThreadAgentType } from '../../bootstrap/state.js'
import type { AppState } from '../../state/AppStateStore.js'
import { registerFrontmatterHooks } from '../../utils/hooks/registerFrontmatterHooks.js'
import { clearSessionHooks } from '../../utils/hooks/sessionHooks.js'
import {
  CCB_DEFAULT_SESSION_AGENT_ID,
  CCB_ROUTER_DELEGATABLE_AGENT_IDS,
} from './agentSessionProfile.js'

function normalizeAgentId(id: string): string {
  return id.trim().toLowerCase()
}

/** WanD keep-set specialists (not orchestrator) eligible for Guid direct Stop hooks. */
export function shouldRegisterSessionGateHooks(
  sessionProfileId: string | undefined,
): boolean {
  if (!sessionProfileId?.trim()) return false
  const id = normalizeAgentId(sessionProfileId)
  if (id === CCB_DEFAULT_SESSION_AGENT_ID) return false
  return CCB_ROUTER_DELEGATABLE_AGENT_IDS.has(id)
}

export function findAgentDefinitionForProfile(
  allAgents: AgentDefinition[],
  sessionProfileId: string,
): AgentDefinition | undefined {
  const id = normalizeAgentId(sessionProfileId)
  return allAgents.find(agent => normalizeAgentId(agent.agentType) === id)
}

export function registerSessionGateHooks(args: {
  sessionId: string
  sessionProfileId: string
  allAgents: AgentDefinition[]
  setAppState: (updater: (prev: AppState) => AppState) => void
}): boolean {
  const { sessionId, sessionProfileId, allAgents, setAppState } = args
  if (!shouldRegisterSessionGateHooks(sessionProfileId)) {
    return false
  }

  const agentDef = findAgentDefinitionForProfile(allAgents, sessionProfileId)
  if (!agentDef?.hooks || Object.keys(agentDef.hooks).length === 0) {
    return false
  }

  registerFrontmatterHooks(
    setAppState,
    sessionId,
    agentDef.hooks,
    `agent '${agentDef.agentType}'`,
    false,
  )
  setMainThreadAgentType(agentDef.agentType)
  console.info(
    `[ACP] session gate hooks registered profile=${sessionProfileId} events=Stop`,
  )
  return true
}

export function clearSessionGateHooks(args: {
  sessionId: string
  setAppState: (updater: (prev: AppState) => AppState) => void
}): void {
  clearSessionHooks(args.setAppState, args.sessionId)
  setMainThreadAgentType(undefined)
}
