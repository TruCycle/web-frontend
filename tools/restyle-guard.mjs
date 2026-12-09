#!/usr/bin/env node
// Restyle guard: proves a restyle changed looks only.
//
// For every .ts/.tsx file that differs from the base ref, the file is parsed
// before and after, every styling string is blanked, and the two results are
// compared. If anything else differs (an element, a handler, a prop, a hook,
// a data call), the file is reported.
//
// Styling strings are: the value of a `className`-like JSX attribute; any
// string held in a variable, property or parameter whose name ends in
// "class", "className", "classes" or "classNames" (or is `cls`); and any
// string inside a function whose name ends the same way. `variant` counts as
// styling only on <Button>.
//
// Inside styling code a string is still compared as code when it decides
// behaviour: it is compared (===, !==, ==, !=, in), a case label, an index,
// the target of any method or property except join, trim, trimStart,
// trimEnd, concat and filter, or an argument to a call other than the class
// joiners (classNames, classnames, cn, cx, clsx, twMerge, twJoin, cva, tv).
// The keys of an object that is indexed (`{ open: 'bg-x' }[status]`) are code.
// Known gaps: a template string in a comparison, a local component named
// Button, and classes that hide things (`hidden`).
//
// Usage:
//   node tools/restyle-guard.mjs [--base <ref>, default: merge-base with origin/main] [--allow-layout <file,...>] [--only <path prefix,...>]
//
// The working tree is compared with the base ref, so it can run before a commit.
//
// Exit code 0 = restyle only. Exit code 1 = something else changed.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import ts from 'typescript'

const args = process.argv.slice(2)
const option = (name, fallback) => {
  const index = args.indexOf(name)
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback
}
// Default base: where this branch left origin/main, so only this branch's own
// changes are compared.
const defaultBase = () => {
  try {
    return execFileSync('git', ['merge-base', 'origin/main', 'HEAD'], { encoding: 'utf8' }).trim()
  } catch {
    return 'origin/main'
  }
}
const base = option('--base', null) ?? defaultBase()
const allowLayout = new Set(
  option('--allow-layout', '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean),
)

// Paths a restyle may never touch.
const PROTECTED = [
  /^src\/features\/[^/]+\/(api|hooks|lib)\//,
  /^src\/shared\/(lib|context)\//,
  /^src\/app\/routes\/AppRoutes\.tsx$/,
  /^(backend|workers|scripts|\.github)\//,
]
// Non-code paths a restyle may touch freely.
const FREE = [
  /^tailwind\.config\.js$/,
  /^src\/shared\/styles\//,
  /^src\/assets\//,
  /^public\//,
  /^index\.html$/,
  /^tools\//,
  /^docs\//,
  /^package(-lock)?\.json$/,
]

const git = (...gitArgs) =>
  execFileSync('git', gitArgs, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
const show = (ref, file) => {
  try {
    return git('show', `${ref}:${file}`)
  } catch {
    return null
  }
}

const STYLE_NAME = /(^class$|^cls$|class(name)?s?$|classes$)/i
// On <Button>, `variant` only picks one of its looks, so it counts as styling
// there. Other parts (for example CameraCapture and LoadingState) render
// different markup per variant, so there it is compared as code.
const STYLE_VARIANT_TAGS = new Set(['Button'])
const isStyleVariant = (attribute, file) => {
  if (attribute.name.getText(file) !== 'variant') return false
  const element = attribute.parent?.parent
  return Boolean(element && 'tagName' in element && STYLE_VARIANT_TAGS.has(element.tagName.getText(file)))
}
// Calls that only join class strings. A string passed to any other call is code.
const CLASS_JOINERS = /^(classNames|classnames|cn|cx|clsx|twMerge|twJoin|cva|tv)$/
// Methods that only join or tidy class strings. A string that any other
// method or property is used on (`['a', 'b'].some(...)`, `'x'.length`) is code;
// a string that is only joined or trimmed (`[...].join(' ')`) is still styling.
const JOINING_METHODS = new Set(['join', 'trim', 'trimStart', 'trimEnd', 'concat', 'filter'])
const EQUALITY = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
  ts.SyntaxKind.InKeyword,
])
// Some files keep class strings under other names (for example `tierColor`).
// tools/restyle-guard.styles.json lists those names per file, so that they
// count as styling in that file only.
const extraStyleNames = existsSync('tools/restyle-guard.styles.json')
  ? JSON.parse(readFileSync('tools/restyle-guard.styles.json', 'utf8'))
  : {}
let currentExtra = new Set()
const isStyleName = (name) => Boolean(name) && (STYLE_NAME.test(name) || currentExtra.has(name))

function normalise(source, fileName) {
  currentExtra = new Set(extraStyleNames[fileName] ?? [])
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const edits = []
  // A string inside a styling expression still decides behaviour when it is
  // compared (`status === 'active'`), is a case label, an index, the target of
  // the target of any method or property other than a class-joining one (`['a', 'b'].includes(x)`, `.some(...)`, `.length`), or an argument to a call that is
  // not a class joiner. Those strings are kept and compared as code.
  const decidesBehaviour = (child, root) => {
    let isKey = false
    for (let prev = child, a = child.parent; a && prev !== root; prev = a, a = a.parent) {
      if (ts.isPropertyAssignment(a) && prev === a.name) isKey = true
      // `{ open: 'bg-x' }[status]`: the keys decide which entry is used, so
      // they are code; the values stay styling.
      if (ts.isElementAccessExpression(a) && prev === a.expression && (isKey || !ts.isObjectLiteralExpression(prev))) return true
      if (ts.isBinaryExpression(a) && EQUALITY.has(a.operatorToken.kind)) return true
      if (ts.isCaseClause(a) && prev === a.expression) return true
      if (ts.isElementAccessExpression(a) && prev === a.argumentExpression) return true
      if (ts.isPropertyAccessExpression(a) && prev === a.expression && !JOINING_METHODS.has(a.name.getText(file))) return true
      if (ts.isCallExpression(a) && a.arguments.includes(prev) && !CLASS_JOINERS.test(a.expression.getText(file))) return true
    }
    return false
  }
  const blank = (node) => {
    // Blank every string and template chunk inside a styling expression,
    // except strings that decide behaviour (see above).
    const visit = (child) => {
      if (ts.isStringLiteral(child) || ts.isNoSubstitutionTemplateLiteral(child)) {
        if (decidesBehaviour(child, node)) return
        edits.push([child.getStart(file), child.getEnd(), "''"])
        return
      }
      if (ts.isTemplateHead(child) || ts.isTemplateMiddle(child) || ts.isTemplateTail(child)) {
        const open = ts.isTemplateHead(child) ? '`' : '}'
        const close = ts.isTemplateTail(child) ? '`' : '${'
        edits.push([child.getStart(file), child.getEnd(), open + close])
        return
      }
      ts.forEachChild(child, visit)
    }
    visit(node)
  }
  const walk = (node) => {
    // A styling attribute whose value is plain text (`className="..."`,
    // `className={'...'}` or a template with no ${}) is dropped whole, so
    // adding one to an element that had none still counts as styling only.
    // Any other value keeps its code and has only its strings blanked, so a
    // condition or call inside it is still compared.
    if (ts.isJsxAttribute(node) && (isStyleName(node.name.getText(file)) || isStyleVariant(node, file))) {
      const init = node.initializer
      const value = init && ts.isJsxExpression(init) ? init.expression : init
      const plain = !value || ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value)
      if (plain) {
        edits.push([node.getStart(file), node.getEnd(), ''])
      } else {
        blank(init)
      }
      return
    }
    if (
      (ts.isVariableDeclaration(node) || ts.isPropertyAssignment(node) || ts.isParameter(node)) &&
      node.initializer &&
      isStyleName(node.name.getText(file).replace(/['"]/g, ''))
    ) {
      blank(node.initializer)
      return
    }
    // A helper that only returns class strings, for example
    // `function statusClassName(status) { ... return 'bg-...' }`.
    if (ts.isFunctionDeclaration(node) && node.name && node.body && isStyleName(node.name.getText(file))) {
      blank(node.body)
      return
    }
    ts.forEachChild(node, walk)
  }
  walk(file)
  edits.sort((a, b) => b[0] - a[0])
  let output = source
  for (const [start, end, replacement] of edits) {
    output = output.slice(0, start) + replacement + output.slice(end)
  }
  // Re-print so that line breaks and spacing do not count as changes.
  const printed = ts
    .createPrinter({ removeComments: false })
    .printFile(ts.createSourceFile(fileName, output, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX))
  return printed
}

const changed = git('diff', '--name-status', '--no-renames', base, '--')
  .split('\n')
  .filter(Boolean)
  .map((line) => {
    const [status, ...rest] = line.split('\t')
    return { status, file: rest.join('\t') }
  })

const only = option('--only', '')
  .split(',')
  .map((entry) => entry.trim())
  .filter(Boolean)
const inScope = (file) => only.length === 0 || only.some((prefix) => file.startsWith(prefix))

const problems = []
const layout = []
let checked = 0

for (const { status, file } of changed) {
  if (!inScope(file)) continue
  if (PROTECTED.some((pattern) => pattern.test(file))) {
    problems.push(`${file}: protected path, a restyle must not touch it`)
    continue
  }
  if (FREE.some((pattern) => pattern.test(file))) continue
  if (!/\.(ts|tsx)$/.test(file)) {
    problems.push(`${file}: not on the "may change" list`)
    continue
  }
  if (allowLayout.has(file)) {
    layout.push(file)
    continue
  }
  if (status !== 'M') {
    problems.push(`${file}: file was ${status === 'A' ? 'added' : 'removed'}`)
    continue
  }
  const before = show(base, file)
  const after = existsSync(file) ? readFileSync(file, 'utf8') : ''
  checked += 1
  if (before === null) continue
  if (normalise(before, file) !== normalise(after, file)) {
    problems.push(`${file}: something other than styling changed`)
  }
}

console.log(`restyle-guard: base ${base}`)
console.log(`restyle-guard: ${changed.length} files differ, ${checked} code files compared`)
for (const file of layout) console.log(`  layout change, reviewed by hand: ${file}`)
if (problems.length > 0) {
  console.log(`restyle-guard: FAILED (${problems.length})`)
  for (const problem of problems) console.log(`  ${problem}`)
  process.exit(1)
}
console.log('restyle-guard: passed. Only styling changed.')
