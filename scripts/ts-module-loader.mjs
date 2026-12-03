// Loads app TypeScript/TSX modules into node:test without a bundler.
// `stubs` replaces named imports; React packages resolve to the installed copies.
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const nodeRequire = createRequire(path.join(root, 'package.json'))
const ts = nodeRequire('typescript')
const realPackages = new Set(['react', 'react/jsx-runtime', 'react-dom/server'])

export function readSource(relative) {
  return fs.readFileSync(path.join(root, relative), 'utf8')
}

export function createLoader(stubs = {}, globals = {}) {
  const cache = new Map()
  function resolveFile(base) {
    for (const candidate of [base, base + '.ts', base + '.tsx', path.join(base, 'index.ts')]) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate
    }
    throw Error('Unresolved test import: ' + path.relative(root, base))
  }
  function load(file) {
    if (cache.has(file)) return cache.get(file)
    const exports = {}
    cache.set(file, exports)
    const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
      fileName: file,
    }).outputText
    const require = (name) => {
      if (Object.hasOwn(stubs, name)) return stubs[name]
      if (realPackages.has(name)) return nodeRequire(name)
      const base = name.startsWith('@/') ? path.join(root, 'src', name.slice(2)) : name.startsWith('.') ? path.resolve(path.dirname(file), name) : null
      if (!base || !base.startsWith(path.join(root, 'src') + path.sep)) throw Error('Unexpected test import: ' + name)
      return load(resolveFile(base))
    }
    vm.runInNewContext(output, { exports, require, module: { exports }, URLSearchParams, Promise, Error, TypeError, Map, Set, JSON, Math, Number, String, Array, Object, ...globals }, { filename: file })
    return exports
  }
  return (relative) => load(resolveFile(path.join(root, relative)))
}
