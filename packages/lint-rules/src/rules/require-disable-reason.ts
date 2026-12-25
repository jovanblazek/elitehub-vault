import type { Rule } from '@oxlint/plugins'

const DISABLE_PATTERN =
  /^\s*(?:eslint|oxlint)-disable(?:-next-line|-line)?(?:\s+(?<rest>[\s\S]*))?$/

export const requireDisableReason: Rule = {
  meta: {
    type: 'problem',
    docs: { description: 'Require a rule name and a reason in lint disable comments' },
    messages: {
      noRule: 'Name the rules to disable. A disable comment without a name turns off every rule.',
      noReason:
        'Fix the violation. If the rule is wrong here, say why: `oxlint-disable-next-line <rule> -- <reason>`.',
    },
    schema: [],
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          const match = DISABLE_PATTERN.exec(comment.value)
          if (!match) {
            continue
          }
          const [ruleNames = '', reason = ''] = (match.groups?.rest ?? '').split(/(?:^|\s)--+\s/)
          if (!ruleNames.trim()) {
            context.report({ loc: comment.loc, messageId: 'noRule' })
          } else if (!reason.trim()) {
            context.report({ loc: comment.loc, messageId: 'noReason' })
          }
        }
      },
    }
  },
}
