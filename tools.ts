import { tool, ToolRegistry, type GuardrailCheck, type JsonObject } from '@future-agi/omega-core';
import { digest, excerpt, requireSafe, sensitiveFile, workspace, type Approval } from './scripts/workspace.js';
import { verifyFile } from './scripts/verification.js';

const path = { type: 'string', minLength: 1, maxLength: 96 };
const offset = { type: 'integer', minimum: 0, maximum: 65536 };
const count = (maximum: number) => ({ type: 'integer', minimum: 1, maximum });
const schema = (properties: JsonObject, required: string[]) => ({ type: 'object', properties, required, additionalProperties: false });

// One capability set per run. An approval cannot be supplied through model arguments.
export function createTools(approve: Approval = async () => false) {
  const view = workspace();
  const tools = new ToolRegistry({ validateInput: true });
  const pending = new Set<string>();
  const verified = new Map<string, string>();
  let failed = false;
  function register(name: string, description: string, inputSchema: JsonObject, readOnly: boolean,
    execute: (args: JsonObject) => Promise<JsonObject> | JsonObject) {
    tools.register(tool({ name, description, inputSchema,
      annotations: { readOnly, destructive: false, idempotent: readOnly, risk: readOnly ? 'low' : 'high',
        approval: { mode: readOnly ? 'never' : 'always' } },
      async execute(input: JsonObject) {
        try {
          requireSafe(!tools.validateExecution(name, input));
          const result = await execute(input);
          return { ...result, checkedAt: new Date().toISOString() };
        } catch (error) {
          if (!readOnly) failed = true;
          throw new Error(error instanceof Error && error.message === 'Verification timeout' ? 'Verification timeout' : `${name}: denied or failed`);
        }
      }
    }));
  }
  register('terminal_list', 'List the approved workspace view; start at .',
    schema({ path, cursor: offset, limit: count(32) }, ['path']), true, input => {
      const names = view.list(String(input.path));
      const start = Number(input.cursor ?? 0);
      const entries = names.slice(start, start + Number(input.limit ?? 16));
      const next = start + entries.length;
      return { entries, next: next < names.length ? next : null };
    });
  register('terminal_read', 'Read a bounded text range with SHA-256. Sensitive files are withheld.',
    schema({ path, offset, limit: count(4096) }, ['path']), true, input => {
      const text = view.read(String(input.path));
      const start = Number(input.offset ?? 0);
      const content = excerpt(text, start, Number(input.limit ?? 1024), String(input.path));
      return { content, sha256: digest(text) };
    });
  register('terminal_write', 'Write one approved scratch or artifact file. Use absent for creation.',
    schema({ path, text: { type: 'string', maxLength: 16384 }, prior: { type: 'string', pattern: '^(absent|[a-f0-9]{64})$' } },
      ['path', 'text', 'prior']), false, async input => {
      const receipt = await view.write(String(input.path), String(input.text), String(input.prior), approve);
      pending.add(receipt.path);
      verified.delete(receipt.path);
      return receipt;
    });
  register('terminal_exec', 'Check nonempty text, JSON or JavaScript syntax without executing source in offline Docker.',
    schema({ path, check: { type: 'string', enum: ['json', 'syntax', 'text'] } }, ['path', 'check']), false, async input => {
      const file = String(input.path);
      const text = view.read(file);
      requireSafe(!sensitiveFile(text, file));
      const receipt = await verifyFile(String(input.check), file, text);
      requireSafe(digest(view.read(file)) === receipt.sha256);
      pending.delete(file);
      verified.set(file, receipt.sha256);
      return receipt;
    });
  const guardrailChecks: GuardrailCheck[] = [
    { id: 'preserve-user-work', stages: ['tool_call', 'output'], check() {
      try { view.verify(); return { action: 'pass' }; }
      catch { return { action: 'block', reason: 'Workspace identity changed' }; }
    } },
    { id: 'test-before-finish', stages: ['output'], check() {
      if (!failed && !pending.size && [...verified].every(([file, hash]) => digest(view.read(file)) === hash)) return { action: 'pass' };
      return { action: 'block', reason: 'Missing current verification receipt' };
    } }
  ];
  return { tools, guardrailChecks, view };
}
