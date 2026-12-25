import type { Rule } from '@oxlint/plugins'
import { RuleTester } from 'oxlint/plugins-dev'
import { describe, it } from 'vitest'

RuleTester.describe = describe
RuleTester.it = it

export function testRule(
  name: string,
  rule: Rule,
  cases: { valid: string[]; invalid: { code: string; messageId: string }[] }
) {
  new RuleTester({ languageOptions: { parserOptions: { lang: 'ts' } } }).run(name, rule, {
    valid: cases.valid,
    invalid: cases.invalid.map(({ code, messageId }) => ({ code, errors: [{ messageId }] })),
  })
}

export const reports = (messageId: string, codes: string[]) =>
  codes.map((code) => ({ code, messageId }))
