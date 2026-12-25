import { noDisableComments } from '../rules/no-disable-comments.ts'
import { noUnsafeCast } from '../rules/no-unsafe-cast.ts'
import { requireLogLabel } from '../rules/require-log-label.ts'
import { reports, testRule } from './testRule.ts'

testRule('no-disable-comments', noDisableComments, {
  valid: ['// Disable the button while saving\nrun()', "const text = '// oxlint-disable-line'"],
  invalid: reports('noDisableComment', [
    '/* oxlint-disable */\nrun()',
    '/* eslint-disable no-console */\nrun()',
    '/* oxlint-disable elitehub/no-disable-comments */\nrun()',
    'run() // oxlint-disable-line',
    'run()\n// oxlint-disable-next-line no-console -- A reason.\nrun()',
  ]),
})

testRule('no-unsafe-cast', noUnsafeCast, {
  valid: ['const a = value as string', 'const a = value as unknown'],
  invalid: reports('noUnsafeCast', [
    'const a = value as unknown as string',
    'const a = value as any as string',
    'const a = value as never',
    'const a = <string>(<unknown>value)',
  ]),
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
