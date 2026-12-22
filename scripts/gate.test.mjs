import test from 'node:test';
import assert from 'node:assert/strict';
import { pollGate } from './proof.ts';

const submission = { project: 'fixture', taskId: 'task-1', candidateHash: 'a'.repeat(64), source: 'fixture' };
const task = { componentKey: 'fixture', id: 'task-1', status: 'SUCCESS', analysisId: 'analysis-1' };
const gate = { analysisId: 'analysis-1', projectStatus: { status: 'OK' } };
const reader = { async task() { return { task }; }, async gate() { return gate; } };

test('poll only the submitted task and exact analysis, even when another finishes later', async () => {
  let calls = 0;
  const result = await pollGate(submission, {
    async task(id) {
      assert.equal(id, 'task-1');
      return { task: ++calls === 1 ? { ...task, status: 'PENDING' } : task };
    },
    async gate(id) {
      assert.equal(id, 'analysis-1');
      return gate;
    }
  });
  assert.equal(calls, 2);
  assert.equal(result.source, 'fixture');
  assert.equal(result.gate, 'OK');
});

test('pending tasks use the available deadline without increasing the five-read budget', async () => {
  let calls = 0;
  const start = performance.now();
  await assert.rejects(pollGate(submission, { ...reader, async task() {
    calls++;
    return { task: { ...task, status: 'IN_PROGRESS' } };
  } }, 2000), /Polling budget/);
  assert.equal(calls, 5);
  assert(performance.now() - start >= 1400);
});

test('reject mismatched tasks, projects, analyses, ignored conditions and missing or non-OK gates', async () => {
  for (const delta of [{ status: 'FAILED' }, { status: 'CANCELED' }, { id: 'other' }, { componentKey: 'other' }, { analysisId: undefined }]) {
    await assert.rejects(pollGate(submission, { ...reader, task: async () => ({ task: { ...task, ...delta } }) }));
  }
  for (const delta of [{ analysisId: 'latest' }, { projectStatus: undefined }, { projectStatus: { status: 'WARN' } }, { projectStatus: { status: 'ERROR' } }, { projectStatus: { status: 'OK', ignoredConditions: true } }]) {
    await assert.rejects(pollGate(submission, { ...reader, gate: async () => ({ ...gate, ...delta }) }));
  }
});

test('an exact task alone cannot attest the live candidate revision', async () => {
  const live = { ...submission, source: 'live', organization: 'controlled', revision: submission.candidateHash };
  await assert.rejects(pollGate(live, reader));
  for (const delta of [{ project: 'other' }, { organization: 'other' }, { revision: 'stale' }, { analysisId: 'latest' }]) {
    await assert.rejects(pollGate(live, { ...reader, async revision() {
      return { project: live.project, organization: live.organization, revision: live.revision, analysisId: task.analysisId, ...delta };
    } }));
  }
});

test('authentication failure and stalled service never pass', async () => {
  await assert.rejects(pollGate(submission, { ...reader, task: async () => { throw new Error('401'); } }), /401/);
  await assert.rejects(pollGate(submission, { ...reader, gate: () => new Promise(() => {}) }, 25), /deadline/);
});
