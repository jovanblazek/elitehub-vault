import type { ESTree, Rule } from '@oxlint/plugins'

const LOG_METHODS = new Set(['trace', 'debug', 'info', 'warn', 'error', 'fatal'])

function literalStart(node: ESTree.Argument | undefined) {
  if (node?.type === 'Literal' && typeof node.value === 'string') {
    return node.value
  }
  return node?.type === 'TemplateLiteral' ? node.quasis[0]?.value.raw : undefined
}

export const requireLogLabel: Rule = {
  meta: {
    type: 'problem',
    docs: { description: 'Require a component label such as `[API]` at the start of log messages' },
    messages: {
      noLabel: 'Start the log message with a component label, such as `[API]` or `[EDDN Worker]`.',
    },
    schema: [],
  },
  create(context) {
    return {
      CallExpression(node) {
        const { callee } = node
        const isLogCall =
          callee.type === 'MemberExpression' &&
          callee.object.type === 'Identifier' &&
          /logger$/i.test(callee.object.name) &&
          callee.property.type === 'Identifier' &&
          LOG_METHODS.has(callee.property.name)
        if (!isLogCall) {
          return
        }
        // Pino takes either `(message)` or `(context, message)`.
        const [first, second] = node.arguments
        const message = literalStart(first) ?? literalStart(second)
        if (message !== undefined && !/^\[[^\]]+\] /.test(message)) {
          context.report({ node, messageId: 'noLabel' })
        }
      },
    }
  },
}
