// Claude Code and Codex both read this JSON reply on stdout, so one script serves both.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const MAX_OUTPUT_PER_CHECK = 20_000

function readStdinJson() {
  try {
    return JSON.parse(readFileSync(0, 'utf8'))
  } catch {
    return {}
  }
}

// --continue reports every failing workspace, not only the first one.
const TURBO_FLAGS = ['--output-logs=errors-only', '--continue']
const CHECKS = [
  { script: 'typecheck', flags: TURBO_FLAGS },
  { script: 'lint', flags: TURBO_FLAGS },
  { script: 'depcruise', flags: [] },
  { script: 'knip', flags: [] },
]

const FORMATTED_FILE = /\.(?:[cm]?js|tsx?|json|css|md|ya?ml)$/

function gitOutput(repoRoot, args) {
  const result = spawnSync('git', args, { cwd: repoRoot, encoding: 'utf8' })
  return result.status === 0 ? result.stdout : null
}

// Counts unmerged commits too, because an agent can commit with --no-verify. If git fails,
// for example because origin/main is missing, the checks still run.
function hasChanges(repoRoot) {
  return (
    gitOutput(repoRoot, ['status', '--porcelain']) !== '' ||
    gitOutput(repoRoot, ['rev-list', '-1', 'origin/main..HEAD']) !== ''
  )
}

function formatUncommittedFiles(repoRoot) {
  const files = [
    gitOutput(repoRoot, ['diff', '--name-only', '--diff-filter=d', '-z', 'HEAD']),
    gitOutput(repoRoot, ['ls-files', '--others', '--exclude-standard', '-z']),
  ]
    .flatMap((output) => output?.split('\0') ?? [])
    .filter((file) => FORMATTED_FILE.test(file))
  return files.length > 0
    ? failureReport(repoRoot, {
        script: 'prettier',
        flags: ['--write', '--log-level=warn', ...files],
      })
    : null
}

function failureReport(repoRoot, { script, flags }) {
  const result = spawnSync('pnpm', [script, ...flags], {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, FORCE_COLOR: '0' },
  })
  if (result.status === 0) {
    return null
  }
  const output = [result.error?.message, result.stdout, result.stderr]
    .filter(Boolean)
    .join('\n')
    .trim()
  return `pnpm ${script}\n${output.slice(-MAX_OUTPUT_PER_CHECK)}`
}

// Turbo prints timings and cache hashes that change on every run, and parallel
// workspaces can log in a different order, so compare only the sorted error lines.
function comparableReport(report) {
  return report
    .split('\n')
    .filter(
      (line) => !/\b\d+(\.\d+)?m?s\b|cache (hit|miss|bypass)|^\s*(Tasks|Cached|Time):/.test(line)
    )
    .toSorted()
    .join('\n')
}

const { session_id: sessionId, cwd } = readStdinJson()
// The session's folder, not this script's: a session that moves into a worktree still loads
// the hook from the main checkout through $CLAUDE_PROJECT_DIR.
const repoRoot =
  spawnSync('git', ['rev-parse', '--show-toplevel'], {
    cwd: cwd ?? process.cwd(),
    encoding: 'utf8',
  }).stdout.trim() || process.cwd()
const lastReportFile = join(tmpdir(), `elitehub-agent-stop-check-${sessionId ?? 'unknown'}.txt`)

if (!hasChanges(repoRoot)) {
  process.exit(0)
}

// A new worktree has no dependencies, and the checks would only report "turbo: command not found".
const failures = existsSync(join(repoRoot, 'node_modules/.bin/turbo'))
  ? [
      // Formatting rewrites files, so it must finish before the checks read them.
      formatUncommittedFiles(repoRoot),
      ...CHECKS.map((check) => failureReport(repoRoot, check)),
    ].filter(Boolean)
  : [
      `Dependencies are not installed in ${repoRoot}. Run \`pnpm install\` there, then finish again.`,
    ]
if (failures.length === 0) {
  rmSync(lastReportFile, { force: true })
  process.exit(0)
}

const report = failures.join('\n\n')
const comparable = comparableReport(report)
const lastReport = existsSync(lastReportFile) ? readFileSync(lastReportFile, 'utf8') : null

// Re-prompt while the agent makes progress. If the same failure comes back after a
// repair pass, the agent cannot fix it, so let it stop instead of looping forever.
if (comparable === lastReport) {
  process.stdout.write(
    JSON.stringify({
      systemMessage: `The code checks still fail with the same errors:\n\n${report}`,
    })
  )
  process.exit(0)
}

writeFileSync(lastReportFile, comparable)
process.stdout.write(
  JSON.stringify({
    decision: 'block',
    reason: [
      'Code checks failed. Fix the issues, then re-run the failing commands.',
      'Fix the code. Do not turn off or loosen a rule, or disable it in a comment, to pass.',
      'If a finding is pre-existing or intentional, say so clearly instead of hiding it.',
      '',
      report,
    ].join('\n'),
  })
)
