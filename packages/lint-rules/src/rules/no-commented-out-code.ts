import type { Comment, Context, Rule } from '@oxlint/plugins'
import { isDocComment, isOnOwnLine, textLines } from '../comments.ts'

const CODE_PATTERNS = [
  /^(?:const|let|var)\s+[\w${}[\],\s]+[=:]/,
  /^(?:export\s+)?(?:async\s+)?function\s*\*?\s*[\w$]*\s*\(/,
  /^(?:export\s+)?class\s+[\w$]+\s*(?:extends\b.*)?\{/,
  /^import\s+(?:type\s+)?(?:[\w${},*\s]+\s+from\s+)?["']/,
  /^export\s+(?:default\s+|type\s+)?(?:const|let|function|class|interface|\{|\*)/,
  /^(?:if|for|while|switch)\s*\(.*\)\s*(?:\{|return\b|$)/,
  /^(?:return|throw)(?:\s+(?:new\s+)?[\w$.]+(?:\(.*\))?|\s+[{[("'`<].*)?;?$/,
  /^(?:await\s+)?[\w$]+(?:\??\.[\w$]+)*\(.*\)\s*;?$/,
  /^(?:this\.)?[\w$]+(?:\.[\w$]+)+\s*=[^=>].*$/,
  // An object property or enum member, such as `identifier: pgType.oid,`
  /^[\w$]+\s*[:=]\s*[^\s,]+,$/,
  /^try\s*\{/,
  /^\}\s*(?:catch|else|finally)\b/,
  /^await\s+[\w$.]+\(/,
]

const EXCLUDED_PATTERNS = [
  /^(?:eslint|oxlint)-/,
  /^@[\w-]+/,
  /https?:\/\//,
  /^(?:TODO|FIXME|HACK|NOTE|XXX)\b/i,
]

/** Matches a prose line that explains the code below it, such as `Kept for the v1 fallback:`. */
const REASON_PATTERN = /^[A-Za-z][^(){}[\];=<>]*$/

function isCodeLine(line: string) {
  return (
    !EXCLUDED_PATTERNS.some((pattern) => pattern.test(line)) &&
    CODE_PATTERNS.some((pattern) => pattern.test(line))
  )
}

function isReasonLine(line: string) {
  return !isCodeLine(line) && REASON_PATTERN.test(line) && /\s|:$/.test(line)
}

function groupAdjacentLineComments(context: Context) {
  const groups: Comment[][] = []
  for (const comment of context.sourceCode.getAllComments()) {
    if (isDocComment(comment) || !isOnOwnLine(context, comment)) {
      continue
    }
    const group = groups.at(-1)
    const previous = group?.at(-1)
    const continuesGroup =
      comment.type === 'Line' &&
      previous?.type === 'Line' &&
      comment.loc.start.line === previous.loc.end.line + 1
    if (group && continuesGroup) {
      group.push(comment)
    } else {
      groups.push([comment])
    }
  }
  return groups
}

export const noCommentedOutCode: Rule = {
  meta: {
    type: 'problem',
    docs: { description: 'Ban commented-out code that has no stated reason' },
    messages: {
      noCode:
        'Delete the commented-out code, because git keeps the history. To keep it on purpose, start the comment with a line that says why.',
    },
    schema: [],
  },
  create(context) {
    return {
      Program() {
        for (const group of groupAdjacentLineComments(context)) {
          const lines = group.flatMap(textLines)
          const [firstLine] = lines
          const [first] = group
          const last = group.at(-1)
          if (first && last && firstLine && !isReasonLine(firstLine) && lines.some(isCodeLine)) {
            context.report({
              loc: { start: first.loc.start, end: last.loc.end },
              messageId: 'noCode',
            })
          }
        }
      },
    }
  },
}
