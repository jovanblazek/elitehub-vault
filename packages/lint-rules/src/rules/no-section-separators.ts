import type { Rule } from '@oxlint/plugins'

/**
 * Three or more of the same separator character at the start. Box-drawing characters appear only
 * in separators, so two of them are enough.
 */
const SEPARATOR_PATTERN = /^\s*(?:([-=*_#~/])\1{2,}|[─━═]{2,})/

export const noSectionSeparators: Rule = {
  meta: {
    type: 'problem',
    docs: { description: 'Ban comments that split a file into sections' },
    messages: {
      noSeparator:
        'Remove the section separator. If the file is hard to follow without it, move a section to its own file.',
    },
    schema: [],
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          // In a multi-line doc comment, `---` can be a Markdown rule or table.
          if (!comment.value.includes('\n') && SEPARATOR_PATTERN.test(comment.value)) {
            context.report({ loc: comment.loc, messageId: 'noSeparator' })
          }
        }
      },
    }
  },
}
