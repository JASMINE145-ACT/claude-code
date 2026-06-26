/**
 * MiniMax-M3 visible model variants for CCB-Wanding.
 *
 * Visible ids: minimax-m3, minimax-m3-thinking
 * Upstream API model: MiniMax-M3 (always)
 */

import { getSettings_DEPRECATED } from '../settings/settings.js'

export const MINIMAX_M3_UPSTREAM_MODEL = 'MiniMax-M3' as const

export const MINIMAX_M3_VARIANT_IDS = [
  'minimax-m3',
  'minimax-m3-thinking',
] as const

export type MiniMaxM3ThinkingMode = 'disabled' | 'adaptive'

export type MiniMaxM3Variant = {
  upstreamModel: typeof MINIMAX_M3_UPSTREAM_MODEL
  thinking: { type: MiniMaxM3ThinkingMode }
}

export function isMiniMaxM3ModelId(modelId: string): boolean {
  if (modelId.trim() === MINIMAX_M3_UPSTREAM_MODEL) {
    return false
  }
  const lower = modelId.trim().toLowerCase()
  return (
    lower === 'minimax-m3' ||
    lower === 'minimax-m3-thinking' ||
    lower === 'minimax-m3-low'
  )
}

/** minimax-m3-low aliases to thinking disabled (not a real low tier). */
export function resolveMiniMaxM3Variant(
  modelId: string,
): MiniMaxM3Variant | null {
  const lower = modelId.trim().toLowerCase()
  if (lower === 'minimax-m3' || lower === 'minimax-m3-low') {
    return {
      upstreamModel: MINIMAX_M3_UPSTREAM_MODEL,
      thinking: { type: 'disabled' },
    }
  }
  if (lower === 'minimax-m3-thinking') {
    return {
      upstreamModel: MINIMAX_M3_UPSTREAM_MODEL,
      thinking: { type: 'adaptive' },
    }
  }
  return null
}

export function shouldExposeMiniMaxM3Variants(): boolean {
  const envModel =
    process.env.ANTHROPIC_MODEL ||
    process.env.ANTHROPIC_DEFAULT_SONNET_MODEL ||
    process.env.ANTHROPIC_DEFAULT_OPUS_MODEL ||
    ''
  const baseUrl = (process.env.ANTHROPIC_BASE_URL ?? '').toLowerCase()
  if (isMiniMaxM3ModelId(envModel) || baseUrl.includes('minimax')) {
    return true
  }

  const settings = getSettings_DEPRECATED() || {}
  const settingsEnv = settings.env ?? {}
  const settingsModel =
    settingsEnv.ANTHROPIC_MODEL ||
    settingsEnv.ANTHROPIC_DEFAULT_SONNET_MODEL ||
    settingsEnv.ANTHROPIC_DEFAULT_OPUS_MODEL ||
    ''
  const settingsUrl = (settingsEnv.ANTHROPIC_BASE_URL ?? '').toLowerCase()
  return (
    isMiniMaxM3ModelId(String(settingsModel)) || settingsUrl.includes('minimax')
  )
}

export function getMiniMaxM3ModelOptions(): Array<{
  value: string
  label: string
  description: string
}> {
  return [
    {
      value: 'minimax-m3',
      label: 'MiniMax M3',
      description: 'Fast default · thinking disabled',
    },
    {
      value: 'minimax-m3-thinking',
      label: 'MiniMax M3 (Thinking)',
      description: 'Adaptive thinking for analysis',
    },
  ]
}
