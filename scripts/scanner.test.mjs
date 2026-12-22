import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { disposable } from './worker.ts';
import { parameters, requireUploadApproval, reserveUpload, runScanner, taskReceipt } from './scanner.ts';
import { openStore } from './mission-store.ts';
import { liveSubmission } from './sonar-cloud.ts';

const config = { organization: 'kowshik-2005', project: 'fixture', region: 'eu' };
const hash = 'a'.repeat(64);
test('upload approval binds mission, region, project and exact bytes', () => {
  const id = crypto.randomUUID();
  const approval = `${id}:eu:fixture:${hash}`;
  requireUploadApproval(approval, id, config, hash);
  for (const value of [undefined, approval.replace(id, crypto.randomUUID()), approval.replace(':eu:', ':us:'),
    approval.replace('fixture', 'other'), approval.replace(hash, 'b'.repeat(64))]) {
    assert.throws(() => requireUploadApproval(value, id, config, hash), /Policy denied/);
  }
});
test('scanner stages exact bytes after approval, suppresses logs and refuses failed or missing receipts', () => {
  for (const mode of ['ok', 'failed', 'missing']) disposable(tmpdir(), (cwd, home) => {
    let reserved = false;
    const invoke = () => runScanner(cwd, home, 'synthetic', parameters(config, hash), 'synthetic-token', '{}\n', config.project,
      () => { reserved = true; }, (_, args, options) => {
        assert(reserved && !options.shell && options.stdio === 'ignore');
        assert(!args.join().includes('synthetic-token'));
        assert.equal(options.env.SONAR_TOKEN, 'synthetic-token');
        assert(!options.env.NIGHTGUARD_WORKER_KEY);
        assert.deepEqual(readdirSync(cwd), ['package.json']);
        assert.equal(readFileSync(join(cwd, 'package.json'), 'utf8'), '{}\n');
        mkdirSync(join(cwd, '.scannerwork'));
        if (mode !== 'missing') writeFileSync(join(cwd, '.scannerwork', 'report-task.txt'), 'projectKey=fixture\nceTaskId=task');
        return { status: mode === 'failed' ? 1 : 0 };
      });
    if (mode === 'ok') assert.equal(invoke(), 'task');
    else assert.throws(invoke);
  });
});
test('scanner fixes scope, Cloud region and exact revision', () => {
  for (const region of ['eu','us','au']) {
    const args = parameters({ ...config, region }, hash);
    assert.deepEqual(args, ['-Dsonar.organization=kowshik-2005','-Dsonar.projectKey=fixture','-Dsonar.sources=.',`-Dsonar.scm.revision=${hash}`,
      ...(region === 'eu' ? [] : [`-Dsonar.region=${region}`])]);
  }
  for (const delta of [{ region: 'other' }, { project: 'x\n-Dsonar.token=y' }, { organization: 'other' }]) assert.throws(() => parameters({ ...config, ...delta }, hash));
  assert.throws(() => parameters(config, 'latest'));
});
test('only unique task and exact project accepted; report URLs never used', () => {
  const text = 'projectKey=fixture\r\nceTaskId=one\r\nceTaskUrl=untrusted\r\n';
  assert.equal(taskReceipt(text, 'fixture'), 'one');
  for (const value of ['', text + 'ceTaskId=two', text.replace('one','../x'), text.replace('fixture','other')]) assert.throws(() => taskReceipt(value, 'fixture'));
});
test('interrupted upload cannot repeat after restart; task binding includes region', () => {
  const id = crypto.randomUUID();
  let db = openStore();
  try {
    db.save({ id, target: 'fixture', state: 'failed', terminal: true, deadline: 0, fingerprint: 'offline-test' });
    reserveUpload(db, id);
  } finally { db.close(); }
  db = openStore();
  try {
    assert.throws(() => reserveUpload(db, id));
    const task = crypto.randomUUID();
    db.bindScan(id, liveSubmission(config, task, hash));
    assert.throws(() => db.bindScan(id, liveSubmission({ ...config, region: 'us' }, task, hash)));
  } finally { db.close(); }
});
