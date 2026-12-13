import { existsSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

// The pre-commit hook also passes deleted files, so a commit that only removes a module
// still typechecks the code that imports it. Prettier and Oxlint must skip those files.
function onExistingFiles(command) {
  return (files) => {
    const existing = files.filter((file) => existsSync(file))
    return existing.length > 0 ? `${command} ${existing.map((file) => `"${file}"`).join(' ')}` : []
  }
}

// tsc cannot check single files against a project tsconfig, so typecheck every
// workspace that holds a staged file, plus the workspaces that depend on it.
function typecheckAffectedWorkspaces(files) {
  const workspaceDirs = new Set(
    files.map((file) =>
      relative(import.meta.dirname, file)
        .split('/')
        .slice(0, 2)
        .join('/')
    )
  )
  const filters = [...workspaceDirs]
    .map((dir) => join(import.meta.dirname, dir, 'package.json'))
    .filter((packageJsonPath) => existsSync(packageJsonPath))
    .map((packageJsonPath) => {
      const { name } = JSON.parse(readFileSync(packageJsonPath, 'utf8'))
      return `--filter=...${name}`
    })
  return filters.length > 0
    ? `turbo run typecheck --output-logs=errors-only ${filters.join(' ')}`
    : []
}

export default {
  '*.{js,ts,tsx,json,css,md,yml,yaml}': onExistingFiles('prettier --write'),
  // Match the `oxlint src` scope of the workspace lint scripts.
  '{apps,packages}/*/src/**/*.{js,ts,tsx}': onExistingFiles('oxlint'),
  '{apps,packages}/*/**/*.{ts,tsx,json}': typecheckAffectedWorkspaces,
}
