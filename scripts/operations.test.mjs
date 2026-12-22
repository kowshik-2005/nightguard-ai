import assert from 'node:assert/strict';
import test from 'node:test';
import { failureCategory, headless, proposalFromAnswer } from './tirion-host.ts';
import { markdown, morning } from './morning.ts';
import { generateKeyPairSync, sign } from 'node:crypto';
import { cloudReader } from './sonar-cloud.ts';
import { pollGate, checkOptimizedRepair, repositoryBaseline } from './proof.ts';
import { repairProjection, source, investigate, prepare } from './roles.ts';
import { applyProposal, reconstruct } from './delegation.ts';
import { diagnose, regression } from './repair-engine.ts';
import { repairInput } from './optimization.ts';
import { workerSettings } from './worker.ts';
import { loadPolicy } from './sandbox-policy.mjs';
import { authenticate, payload, recordDecision, scannerCandidate, cloudReview } from './review.ts';
import { openStore } from './mission-store.ts';
import { digest } from './workspace.ts';
import { mission } from './mission.ts';

test('repository version repair binds real input, minimal prompt, scope and reconstruction without dispatch', async () => {
  const input = source('tirion');
  const { base } = input;
  assert.equal(base, source('repository').base);
  const fixture = source('proof').base;
  assert.notEqual(base, fixture);
  for (const other of [fixture, base + ' ', '{"name":"nightguard-ai","private":true}']) {
    assert.throws(() => repairProjection(other));
    await assert.rejects(repositoryBaseline(other));
  }
  const investigation = investigate(base);
  if (!investigation.findings.length) {
    assert.throws(() => repairProjection(base));
    return;
  }
  const task = prepare(investigation, input);
  assert.equal(task.finding.rule, 'invalid-version');
  const projection = repairProjection(base);
  const missing = !Object.hasOwn(JSON.parse(base), 'version');
  assert.deepEqual(projection, { private: true, version: missing ? null : 'invalid' });
  const { text, metrics } = repairInput(projection);
  assert.deepEqual(JSON.parse(text).manifest, projection);
  assert.doesNotMatch(text, /scripts|dependencies|nightguard-ai|tokenizer/);
  const modelReceipt = { model: 'offline', usage: null, responseBytes: 19, role: 'repair', provider: 'tirion-openai', requests: 1, fallback: false, promptBytes: Buffer.byteLength(text), latencyMs: 1 };
  const execution = { settingsHash: digest(workerSettings('offline')), requestHash: digest(text), optimization: metrics, modelReceipt };
  checkOptimizedRepair(base, execution);
  assert.throws(() => checkOptimizedRepair(base, { ...execution, requestHash: digest(base) }));
  const proposal = proposalFromAnswer('{"version":"0.1.0"}');
  const candidate = applyProposal(base, proposal);
  assert.deepEqual(JSON.parse(candidate), { ...JSON.parse(base), ...proposal });
  if (missing) assert.equal(candidate.replace(/^  "version": "0.1.0",\r?\n/m, ''), base);
  assert.throws(() => applyProposal(base, { version: '01.0.0' }));
  const check = diagnose(base)[0].regression;
  assert.equal(regression(check, base, candidate).passed, true);
  assert.equal(regression(check, base, JSON.stringify({ ...JSON.parse(candidate), private: false })).passed, false);
  const change = { op: missing ? 'add' : 'replace', path: '/version', value: proposal.version };
  const patch = { origin: 'tirion', change, patchHash: digest(JSON.stringify(change)), image: loadPolicy().image, baseHash: digest(base), candidateHash: digest(candidate) };
  assert.equal(reconstruct(base, patch), candidate);
  for (const delta of [{ path: '/scripts' }, { op: missing ? 'replace' : 'add' }, { value: '2.0.0' }]) {
    const altered = { ...change, ...delta };
    assert.throws(() => reconstruct(base, { ...patch, change: altered, patchHash: digest(JSON.stringify(altered)) }));
  }
  assert.throws(() => reconstruct(fixture, { ...patch, baseHash: digest(fixture) }));
});

test('fixed headless policy, no ambiguous output and no diagnostic disclosure', () => {
  for (const [flag, value] of [['--deny-tool','*'],['--max-model-requests','1'],['--shell-sandbox','required'],['--prompt-permission-mode','fail-on-ask']]) {
    assert.equal(headless[headless.indexOf(flag) + 1], value);
  }
  assert.deepEqual(proposalFromAnswer('{"version":"1.0.0"}\n'), { version: '1.0.0' });
  for (const reply of ['{}','{"version":"1.0.0","version":"2.0.0"}', '```json', '{"version":"1.0.0","other":true}']) assert.throws(() => proposalFromAnswer(reply));
  assert.equal(failureCategory('Access is denied (os error 5) synthetic'), 'access-denied');
  assert.equal(failureCategory('401 sensitive fixture'), 'authentication');
});

test('Cloud reader uses only fixed origins, exact revision and analysis; no live request', async t => {
  const revision = 'a'.repeat(64);
  const config = { organization: 'test-org', project: 'test-project', region: 'eu' };
  const submission = { ...config, taskId: 'task1', source: 'live', revision, candidateHash: revision };
  const paths = [];
  const fake = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.hostname, 'sonarcloud.io');
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers.authorization, 'Bearer synthetic');
    paths.push(url.pathname);
    if (url.pathname === '/api/ce/task') return Response.json({ task: { id: 'task1', type: 'REPORT', organization: config.organization, componentKey: config.project, status: 'SUCCESS', analysisId: 'analysis1' } });
    if (url.pathname === '/api/project_analyses/search') return Response.json({ analyses: [{ key: 'newer' }, { key: 'analysis1', revision }] });
    assert.equal(url.searchParams.get('analysisId'), 'analysis1');
    return Response.json({ projectStatus: { status: 'OK', ignoredConditions: false, conditions: [{ status: 'OK' }] } });
  });
  const reader = cloudReader(config, 'synthetic');
  assert.equal((await pollGate(submission, reader)).analysisId, 'analysis1');
  assert.deepEqual(paths, ['/api/ce/task','/api/project_analyses/search','/api/qualitygates/project_status']);
  assert.throws(() => cloudReader({ ...config, region: 'redirect' }, 'synthetic'));
  for (const response of [() => new Response(null, { status: 401 }), () => Response.json({ projectStatus: { status: 'OK', ignoredConditions: false, conditions: [] } }), () => Response.json('x'.repeat(270000))]) {
    fake.mock.mockImplementation(async () => response());
    await assert.rejects(reader.gate('analysis1', new AbortController().signal));
  }
});

test('review binds a short-lived signature to one mission, candidate and proof; fixtures cannot be approved', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const key = publicKey.export({ type: 'spki', format: 'der' });
  const pinned = key.toString('base64');
  const m = await mission({ start: 'clean' });
  const binding = { missionId: m.id, base: digest('base'), candidate: digest('candidate'), proof: digest('proof') };
  for (const action of ['deny','approve']) {
    const body = { ...binding, reviewer: digest(key), action, requestId: crypto.randomUUID(), expires: Date.now() + 60000 };
    const signed = { ...body, signature: sign(null, payload(body), privateKey).toString('base64') };
    authenticate(signed, binding, pinned);
    assert.throws(() => authenticate(signed, binding, pinned, body.expires));
    for (const delta of [{ missionId: 'other' }, { candidate: 'stale' }, { proof: 'stale' }, { reviewer: 'untrusted' }, { action: 'merge' }, { requestId: 'replayed' }]) {
      assert.throws(() => authenticate({ ...signed, ...delta }, binding, pinned));
    }
    assert.throws(() => recordDecision(signed, pinned));
  }
});

test('interrupted before dispatch never starts a provider on resume', async () => {
  const id = crypto.randomUUID();
  const db = openStore();
  try { db.save({ id, target: 'tirion', state: 'ready', deadline: Date.now() + 30000, fingerprint: 'offline-test' }); }
  finally { db.close(); }
  const report = await mission({ resume: id });
  assert.equal(report.state, 'review_required');
  assert.equal(report.tasks.length, 0);
});

test('duplicate scanner binding is idempotent, competing task is refused', () => {
  const id = crypto.randomUUID();
  const db = openStore();
  const scan = { taskId: crypto.randomUUID(), project: 'fixture', source: 'fixture', candidateHash: digest('fixture') };
  try {
    db.save({ id, target: 'fixture', state: 'failed', terminal: true, deadline: 0, fingerprint: 'offline-test' });
    db.bindScan(id, scan);
    db.bindScan(id, scan);
    assert.throws(() => db.bindScan(id, { ...scan, taskId: crypto.randomUUID() }));
    assert.equal(db.report(db.load(id)).events.length, 1);
  } finally { db.close(); }
});

test('UTC report is read-only, records blockers and never promotes a quiet night', async () => {
  assert.throws(() => morning('2025-02-30'));
  const quiet = morning('1970-01-01');
  assert.match(markdown(quiet), /No runs recorded/);
  const m = await mission({ start: 'fixture' });
  assert.throws(() => scannerCandidate(m.id));
  await assert.rejects(cloudReview(m.id, { region: 'eu', project: 'fixture', organization: 'fixture' }, 'fake-task', 'synthetic'));
  const report = morning(m.events[0].utc.slice(0,10));
  const row = report.rows.find(r => r.id === m.id);
  assert.equal(row.state, 'awaiting_artifact');
  assert.equal(row.integrity, 'incomplete');
  assert.equal(report.mergeAllowed, false);
  assert(markdown(report).includes(m.id));
  assert.deepEqual(await mission({ report: m.id }), m);
});
