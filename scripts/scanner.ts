import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openStore } from './mission-store.js';
import { scannerCandidate } from './review.js';
import { cloudReader, liveSubmission, type CloudConfig } from './sonar-cloud.js';
import { isolated, pinned } from './worker.js';
import { digest, load, requireSafe } from './workspace.js';

export function parameters(config: CloudConfig, revision: string) {
  requireSafe(config.organization === 'kowshik-2005' && /^[\w.:-]{1,200}$/.test(config.project));
  requireSafe(['eu','us','au'].includes(config.region) && /^[a-f0-9]{64}$/.test(revision));
  return [`-Dsonar.organization=${config.organization}`, `-Dsonar.projectKey=${config.project}`,
    '-Dsonar.sources=.', `-Dsonar.scm.revision=${revision}`,
    ...(config.region === 'eu' ? [] : [`-Dsonar.region=${config.region}`])];
}

export function taskReceipt(text: string, project: string) {
  const fields = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    if (!line) continue;
    const match = /^([A-Za-z][\w.]*)=(.*)$/.exec(line);
    requireSafe(match && !fields.has(match[1]));
    fields.set(match[1], match[2]);
  }
  const task = fields.get('ceTaskId');
  requireSafe(fields.get('projectKey') === project && task && /^[\w-]{1,128}$/.test(task));
  return task;
}

export function reserveUpload(store: ReturnType<typeof openStore>, id: string) {
  const report = store.report(store.load(id));
  requireSafe(!report.events.some(e => ['cloud.upload-intent','cloud.submission'].includes(e.kind)));
  store.event(id, 'cloud.upload-intent');
}

export function requireUploadApproval(approval: string | undefined, id: string, config: CloudConfig, revision: string) {
  requireSafe(approval === `${id}:${config.region}:${config.project}:${revision}`);
}

export function scan(id: string, config: CloudConfig) {
  const { NIGHTGUARD_SCAN_ROOT: parent, NIGHTGUARD_SCANNER: file, NIGHTGUARD_SCANNER_SHA256: hash,
    NIGHTGUARD_SCAN_TOKEN: token, NIGHTGUARD_UPLOAD: approval } = process.env;
  delete process.env.NIGHTGUARD_SCAN_TOKEN;
  requireSafe(parent && file && hash && token && !process.env.SONAR_TOKEN);
  cloudReader(config, token); // Validate before any side effect; never fetch with the analysis token.
  const candidate = scannerCandidate(id);
  const revision = digest(candidate);
  requireUploadApproval(approval, id, config, revision);
  const args = parameters(config, revision);
  const cli = pinned(file, hash);
  return isolated(parent, (cwd, home) => {
    const store = openStore();
    try {
      const taskId = runScanner(cwd, home, cli, args, token, candidate, config.project, () => reserveUpload(store, id));
      store.bindScan(id, liveSubmission(config, taskId, revision));
      return { missionId: id, taskId, revision, state: 'submitted', mergeAllowed: false };
    } finally { store.close(); }
  });
}

export function runScanner(cwd: string, home: string, cli: string, args: string[], token: string,
  candidate: string, project: string, reserve: () => void, launch = spawnSync) {
    const revision = digest(candidate);
    const source = join(cwd, 'package.json');
    writeFileSync(source, candidate, { flag: 'wx', mode: 0o400 });
    requireSafe(digest(load(source)) === revision);
    reserve();
    const result = launch(cli, args, { cwd, shell: false, windowsHide: true, stdio: 'ignore',
      env: { SystemRoot: process.env.SystemRoot, HOME: home, TEMP: home, TMP: home, TMPDIR: home,
        SONAR_USER_HOME: home, SONAR_TOKEN: token }, timeout: 180000, killSignal: 'SIGKILL' });
    requireSafe(!result.error && !result.signal && result.status === 0 && digest(load(source)) === revision);
    return taskReceipt(load(join(cwd, '.scannerwork', 'report-task.txt')), project);
}
