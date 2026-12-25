import type { Plugin } from '@oxlint/plugins'
import { noCommentedOutCode } from './rules/no-commented-out-code.ts'
import { noPlaceholderComments } from './rules/no-placeholder-comments.ts'
import { noRestatingComments } from './rules/no-restating-comments.ts'
import { noSectionSeparators } from './rules/no-section-separators.ts'
import { noStepComments } from './rules/no-step-comments.ts'
import { noUnsafeCast } from './rules/no-unsafe-cast.ts'
import { requireDisableReason } from './rules/require-disable-reason.ts'
import { requireLogLabel } from './rules/require-log-label.ts'

// Node loads this file without a build, so imports here use `.ts` instead of the usual `.js`.
const plugin: Plugin = {
  meta: { name: 'elitehub' },
  rules: {
    'no-commented-out-code': noCommentedOutCode,
    'no-placeholder-comments': noPlaceholderComments,
    'no-restating-comments': noRestatingComments,
    'no-section-separators': noSectionSeparators,
    'no-step-comments': noStepComments,
    'no-unsafe-cast': noUnsafeCast,
    'require-disable-reason': requireDisableReason,
    'require-log-label': requireLogLabel,
  },
}

export default plugin
