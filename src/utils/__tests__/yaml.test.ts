import { describe, expect, test } from 'bun:test'
import { parseYaml } from '../yaml.js'

describe('parseYaml', () => {
  test('parses simple frontmatter fields', () => {
    const parsed = parseYaml(
      'name: wande-orchestrator\ndescription: "router"',
    ) as {
      name?: string
      description?: string
    }
    expect(parsed.name).toBe('wande-orchestrator')
    expect(parsed.description).toBe('router')
  })

  test('parses multiline block scalar frontmatter', () => {
    const parsed = parseYaml(
      'name: wande-orchestrator\ndescription: |\n  CCB-Wanding default router',
    ) as { name?: string; description?: string }
    expect(parsed.name).toBe('wande-orchestrator')
    expect(parsed.description).toContain('CCB-Wanding')
  })
})
