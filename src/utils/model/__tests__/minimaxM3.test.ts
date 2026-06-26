import { describe, expect, test } from 'bun:test'
import {
  getMiniMaxM3ModelOptions,
  isMiniMaxM3ModelId,
  resolveMiniMaxM3Variant,
  shouldExposeMiniMaxM3Variants,
} from '../minimaxM3.js'

describe('minimaxM3', () => {
  test('resolveMiniMaxM3Variant maps visible ids to upstream MiniMax-M3 + thinking', () => {
    expect(resolveMiniMaxM3Variant('minimax-m3')).toEqual({
      upstreamModel: 'MiniMax-M3',
      thinking: { type: 'disabled' },
    })
    expect(resolveMiniMaxM3Variant('minimax-m3-low')).toEqual({
      upstreamModel: 'MiniMax-M3',
      thinking: { type: 'disabled' },
    })
    expect(resolveMiniMaxM3Variant('minimax-m3-thinking')).toEqual({
      upstreamModel: 'MiniMax-M3',
      thinking: { type: 'adaptive' },
    })
    expect(resolveMiniMaxM3Variant('claude-sonnet-4-6')).toBeNull()
  })

  test('isMiniMaxM3ModelId recognizes variant ids', () => {
    expect(isMiniMaxM3ModelId('minimax-m3')).toBe(true)
    expect(isMiniMaxM3ModelId('minimax-m3-thinking')).toBe(true)
    expect(isMiniMaxM3ModelId('MiniMax-M3')).toBe(false)
  })

  test('getMiniMaxM3ModelOptions exposes both selectable variants', () => {
    const options = getMiniMaxM3ModelOptions()
    expect(options.map(o => o.value)).toEqual([
      'minimax-m3',
      'minimax-m3-thinking',
    ])
  })

  test('shouldExposeMiniMaxM3Variants when minimax env or base URL present', () => {
    const prevModel = process.env.ANTHROPIC_MODEL
    const prevSonnet = process.env.ANTHROPIC_DEFAULT_SONNET_MODEL
    const prevOpus = process.env.ANTHROPIC_DEFAULT_OPUS_MODEL
    const prevUrl = process.env.ANTHROPIC_BASE_URL
    const prevConfigDir = process.env.CLAUDE_CONFIG_DIR
    delete process.env.ANTHROPIC_MODEL
    delete process.env.ANTHROPIC_DEFAULT_SONNET_MODEL
    delete process.env.ANTHROPIC_DEFAULT_OPUS_MODEL
    delete process.env.ANTHROPIC_BASE_URL
    process.env.CLAUDE_CONFIG_DIR = `${process.cwd()}/src/utils/model/__tests__/fixtures/empty-settings`
    expect(shouldExposeMiniMaxM3Variants()).toBe(false)
    process.env.ANTHROPIC_MODEL = 'minimax-m3'
    expect(shouldExposeMiniMaxM3Variants()).toBe(true)
    delete process.env.ANTHROPIC_MODEL
    process.env.ANTHROPIC_BASE_URL = 'https://api.minimaxi.com/anthropic'
    expect(shouldExposeMiniMaxM3Variants()).toBe(true)
    delete process.env.ANTHROPIC_BASE_URL
    expect(shouldExposeMiniMaxM3Variants()).toBe(false)
    if (prevModel === undefined) delete process.env.ANTHROPIC_MODEL
    else process.env.ANTHROPIC_MODEL = prevModel
    if (prevSonnet === undefined)
      delete process.env.ANTHROPIC_DEFAULT_SONNET_MODEL
    else process.env.ANTHROPIC_DEFAULT_SONNET_MODEL = prevSonnet
    if (prevOpus === undefined) delete process.env.ANTHROPIC_DEFAULT_OPUS_MODEL
    else process.env.ANTHROPIC_DEFAULT_OPUS_MODEL = prevOpus
    if (prevUrl === undefined) delete process.env.ANTHROPIC_BASE_URL
    else process.env.ANTHROPIC_BASE_URL = prevUrl
    if (prevConfigDir === undefined) delete process.env.CLAUDE_CONFIG_DIR
    else process.env.CLAUDE_CONFIG_DIR = prevConfigDir
  })
})
