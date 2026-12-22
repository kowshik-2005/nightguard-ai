import { readdirSync, realpathSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { digest, load, requireSafe, sensitive } from './workspace.js';

const root = realpathSync.native(fileURLToPath(new URL('../', import.meta.url)));
const extensions = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs'];
const isTest = (path: string) => /\.(test|spec)\.[^.]+$/.test(path);
const words = (text: string): string[] => text.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().match(/[a-z0-9]+/g) ?? [];

// Mirror this checkout's root entry points and scripts, never walking runtime state or fixtures.
function inventory() {
  requireSafe(realpathSync.native(join(root, 'scripts')) === join(root, 'scripts'));
  const paths = ['quickstart.ts', 'skills.ts', 'tools.ts'];
  for (const entry of readdirSync(join(root, 'scripts'), { withFileTypes: true })) {
    if (!extensions.includes(posix.extname(entry.name))) continue;
    requireSafe(entry.isFile() && /^[a-zA-Z0-9][a-zA-Z0-9.-]*$/.test(entry.name) && !sensitive(entry.name));
    paths.push(`scripts/${entry.name}`);
  }
  requireSafe(paths.length <= 256);
  return paths.sort((a, b) => a.localeCompare(b, 'en'));
}

function resolveLocal(from: string, specifier: string, paths: Set<string>) {
  if (!/^\.\.?\//.test(specifier)) return;
  const path = posix.join(posix.dirname(from), specifier);
  const ext = posix.extname(path);
  const stem = path.slice(0, path.length - ext.length);
  const substitutes: Record<string, string[]> = { '.js': ['.ts', '.tsx'], '.mjs': ['.mts'], '.cjs': ['.cts'], '.jsx': ['.tsx'] };
  const candidates = ext ? [...(substitutes[ext] ?? []).map(e => stem + e), path]
    : extensions.flatMap(e => [path + e, `${path}/index${e}`]);
  return candidates.find(candidate => paths.has(candidate));
}

function analyze(path: string, text: string, paths: Set<string>) {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const dependencies = new Set<string>();
  // Only retain fingerprints and locations, not ASTs, literals, names or import text.
  const terms = new Map<string, { line: number; weight: number }>();
  function visit(node: ts.Node) {
    const module = ts.isImportDeclaration(node) || ts.isExportDeclaration(node) ? node.moduleSpecifier
      : ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require')) ? node.arguments[0] : undefined;
    if (module && ts.isStringLiteral(module)) {
      const target = resolveLocal(path, module.text, paths);
      if (target) dependencies.add(target);
    }
    // Direct Node subprocesses use checkout-relative scripts, not importer-relative paths.
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) &&
        ['spawn', 'spawnSync', 'execFile', 'execFileSync'].includes(node.expression.text) &&
        node.arguments[0]?.getText(file) === 'process.execPath' && node.arguments[1] && ts.isArrayLiteralExpression(node.arguments[1])) {
      for (const arg of node.arguments[1].elements) {
        if (!ts.isStringLiteral(arg)) continue;
        const entry = arg.text.replace(/^\.\//, '');
        if (paths.has(entry)) dependencies.add(entry);
      }
    }
    if (ts.isIdentifier(node) && !sensitive(node.text)) {
      const weight = ts.isDeclarationStatement(node.parent) || ts.isVariableDeclaration(node.parent) ? 5 : 1;
      const line = file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
      for (const term of new Set([node.text.toLowerCase(), ...words(node.text)])) {
        const key = digest(term);
        if ((terms.get(key)?.weight ?? 0) < weight) terms.set(key, { line, weight });
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  return { dependencies: [...dependencies].sort((a, b) => a.localeCompare(b, 'en')), terms };
}

// Process-local by design. Refresh all resolutions on additions/removals, even for unchanged importers.
let cache = new Map<string, ReturnType<typeof analyze> & { hash: string }>();
export function repository(query: string, changed: string[], incremental = true) {
  requireSafe(typeof query === 'string' && query.length <= 512 && Array.isArray(changed) && changed.length <= 256);
  const paths = inventory();
  const known = new Set(paths);
  const seeds = new Set(changed);
  for (const path of seeds) requireSafe(known.has(path));
  const stable = incremental && cache.size === paths.length && paths.every(path => cache.has(path));
  const next = new Map<string, ReturnType<typeof analyze> & { hash: string }>();
  const reverse = new Map(paths.map(path => [path, [] as string[]]));
  let parsed = 0;
  const graph = paths.map(path => {
    const text = load(join(root, path));
    const hash = digest(text);
    const previous = stable ? cache.get(path) : undefined;
    const entry = previous?.hash === hash ? previous : { hash, ...analyze(path, text, known) };
    if (entry !== previous) parsed++;
    next.set(path, entry);
    for (const dependency of entry.dependencies) reverse.get(dependency)!.push(path);
    return { path, dependencies: [...entry.dependencies] };
  });
  if (incremental) cache = next;
  const affected = new Set(seeds);
  for (const path of affected) for (const importer of reverse.get(path)!) affected.add(importer);
  const files = [...affected].sort((a, b) => a.localeCompare(b, 'en'));
  const tokens = [...new Set([...words(query), ...(query.toLowerCase().match(/[a-z0-9_]+/g) ?? [])])].slice(0, 24);
  const context = paths.map(path => {
    const names = words(path);
    let score = seeds.has(path) ? 8 : affected.has(path) ? 2 : 0;
    let line = 1, best = 0;
    for (const token of tokens) {
      if (names.includes(token)) score += 4;
      const hit = next.get(path)!.terms.get(digest(token));
      if (!hit) continue;
      score += hit.weight;
      if (hit.weight > best) { best = hit.weight; line = hit.line; }
    }
    return { path, line, score };
  }).filter(hit => hit.score > 0).sort((a, b) => b.score - a.score || a.path.localeCompare(b.path)).slice(0, 8);
  return { index: { files: paths.length, parsed, reused: paths.length - parsed }, graph, impact: { files, tests: files.filter(isTest) }, context };
}
