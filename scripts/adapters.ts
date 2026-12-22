import { createHash } from 'node:crypto';
import { lstat, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ts from 'typescript';

// Only these two signatures and a single binary return are in the fixture language.
type Check = readonly [number, number, number | boolean];
type Adapter = {
  file: string; language: 'typescript' | 'javascript'; rule: string;
  signature: string; operands: readonly [string, string]; before: string; after: string;
  regression: Check; existing: Check[];
};
const registry: Adapter[] = [
  { file: 'quota.ts', language: 'typescript', rule: 'exclusive-quota-boundary',
    signature: 'export function withinQuota(used: number, limit: number): boolean',
    operands: ['used', 'limit'], before: '<', after: '<=',
    regression: [5, 5, true], existing: [[4, 5, true], [6, 5, false]] },
  { file: 'balance.js', language: 'javascript', rule: 'expense-added-not-deducted',
    signature: 'export function remaining(total, spent)',
    operands: ['total', 'spent'], before: '+', after: '-',
    regression: [9, 4, 5], existing: [[7, 0, 7], [0, 0, 0]] },
];
const digest = (source: string) => createHash('sha256').update(source).digest('hex');
function guard(ok: unknown): asserts ok {
  if (!ok) throw new Error('Unsupported adapter input or patch');
}

function classify(adapter: Adapter, source: string) {
  guard(typeof source === 'string' && Buffer.byteLength(source) <= 512);
  const tree = ts.createSourceFile(adapter.file, source, ts.ScriptTarget.ES2022);
  const fn = tree.statements[0];
  guard(fn && ts.isFunctionDeclaration(fn) && fn.body && tree.statements.length === 1);
  const stmt = fn.body.statements[0];
  guard(stmt && ts.isReturnStatement(stmt) && fn.body.statements.length === 1);
  const expr = stmt.expression;
  guard(expr && ts.isBinaryExpression(expr) && ts.isIdentifier(expr.left) && ts.isIdentifier(expr.right));
  const token = expr.operatorToken;
  const op = token.getText(tree);
  const [left, right] = adapter.operands;
  guard(expr.left.text === left && expr.right.text === right && [adapter.before, adapter.after].includes(op));
  // Reject parser recovery, extra syntax, comments, and signature drift.
  guard(source === `${adapter.signature} {\n  return ${left} ${op} ${right};\n}\n`);
  return { op, start: token.getStart(tree), end: token.end };
}

// Interpret only a classified operator over trusted scalar test data. Never load fixture code.
function evaluate(adapter: Adapter, source: string) {
  const { op } = classify(adapter, source);
  function check([a, b, expected]: Check) {
    switch (op) {
      case '<': return (a < b) === expected;
      case '<=': return (a <= b) === expected;
      case '+': return a + b === expected;
      case '-': return a - b === expected;
      default: throw new Error('Unsupported operator');
    }
  }
  return { regression: check(adapter.regression), existing: adapter.existing.every(check) };
}

function repair(adapter: Adapter, base: string) {
  const { op, start, end } = classify(adapter, base);
  guard(op === adapter.before);
  return base.slice(0, start) + adapter.after + base.slice(end);
}

export function validateAdapterPatch(file: string, base: string, candidate: string) {
  const adapter = registry.find(entry => entry.file === file);
  guard(adapter && candidate === repair(adapter, base));
  const baseline = evaluate(adapter, base);
  const patched = evaluate(adapter, candidate);
  return { file: adapter.file, language: adapter.language, rule: adapter.rule,
    baseHash: digest(base), candidateHash: digest(candidate), baseline, candidate: patched,
    passed: !baseline.regression && baseline.existing && patched.regression && patched.existing };
}

export async function inspectAdapters() {
  const summaries = [];
  for (const adapter of registry) {
    const url = new URL(`../fixtures/adapters/${adapter.file}`, import.meta.url);
    const info = await lstat(url);
    guard(info.isFile() && info.size <= 512);
    const source = (await readFile(url, 'utf8')).replaceAll('\r\n', '\n');
    const scratch = await mkdtemp(join(tmpdir(), 'nightguard-adapter-'));
    try {
      const path = join(scratch, adapter.file);
      await writeFile(path, source, { flag: 'wx', mode: 0o600 });
      const base = await readFile(path, 'utf8');
      guard(base === source);
      await writeFile(path, repair(adapter, base));
      summaries.push(validateAdapterPatch(adapter.file, base, await readFile(path, 'utf8')));
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  }
  return summaries;
}
