/**
 * YAML parsing wrapper.
 *
 * Uses Bun.YAML (built-in, zero-cost) when running under Bun and Bun.YAML.parse
 * exists, otherwise falls back to the `yaml` npm package. CCB-Wanding vendor bun
 * may define `Bun` without `Bun.YAML`; guard before calling parse.
 */

export function parseYaml(input: string): unknown {
  if (typeof Bun !== 'undefined' && Bun.YAML?.parse) {
    return Bun.YAML.parse(input)
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require('yaml') as typeof import('yaml')).parse(input)
}
