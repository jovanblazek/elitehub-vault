import { noUnsafeCast } from '../rules/no-unsafe-cast.ts'
import { requireDisableReason } from '../rules/require-disable-reason.ts'
import { requireLogLabel } from '../rules/require-log-label.ts'
import { reports, testRule } from './testRule.ts'

testRule('no-unsafe-cast', noUnsafeCast, {
  valid: ['const a = value as string', 'const a = value as unknown'],
  invalid: reports('noUnsafeCast', [
    'const a = value as unknown as string',
    'const a = value as any as string',
    'const a = value as never',
    'const a = <string>(<unknown>value)',
  ]),
})

testRule('require-disable-reason', requireDisableReason, {
  valid: [
    '// oxlint-disable-next-line no-console -- The CLI prints its result.\nrun()',
    '// oxlint-enable no-console\nrun()',
  ],
  invalid: [
    ...reports('noReason', [
      '// oxlint-disable-next-line no-console\nrun()',
      '/* eslint-disable no-console, no-empty */\nrun()',
      '// oxlint-disable-next-line no-console --\nrun()',
    ]),
    ...reports('noRule', [
      '// oxlint-disable-next-line\nrun()',
      '// oxlint-disable-next-line -- because\nrun()',
    ]),
  ],
})

testRule('require-log-label', requireLogLabel, {
  valid: [
    "logger.info('[API] Started')",
    "logger.error(error, '[API] Failed')",
    'logger.info(`[BullMQ] Job: ${name}`)',
    'logger.info(message)',
    "console.info('Started')",
  ],
  invalid: reports('noLabel', [
    "this.logger.info('Started')",
    "logger.info('Started')",
    "logger.error(error, 'Failed')",
    'logger.warn({ id }, `Failed ${id}`)',
  ]),
})
