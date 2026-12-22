import { lstatSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { requireSafe } from './workspace.js';

// Each Node test process owns a private ledger. Crash probes inherit only its basename.
export function stateDirectory() {
  const root = resolve('.nightguard');
  if (!process.env.NODE_TEST_CONTEXT) return root;
  mkdirSync(root, { recursive: true, mode: 0o700 });
  requireSafe(lstatSync(root).isDirectory() && realpathSync.native(root) === root);
  const name = process.env.NIGHTGUARD_TEST_LEDGER;
  if (name) {
    requireSafe(/^test-[A-Za-z0-9]{6}$/.test(name));
    const dir = join(root, name);
    requireSafe(lstatSync(dir).isDirectory() && realpathSync.native(dir) === dir);
    return dir;
  }
  const owned = mkdtempSync(join(root, 'test-'));
  process.env.NIGHTGUARD_TEST_LEDGER = owned.slice(root.length + 1);
  process.once('exit', () => rmSync(owned, { recursive: true, force: true }));
  return owned;
}
