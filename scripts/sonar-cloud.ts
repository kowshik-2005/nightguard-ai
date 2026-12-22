import { collectProof, type Reader, type Submission } from './proof.js';
import { reconstruct, type Patch } from './delegation.js';
import { digest, requireSafe } from './workspace.js';

// V1 accepts an externally submitted main-branch scan, never a URL from report-task.txt.
export type CloudConfig = { organization: string; project: string; region: 'eu' | 'us' | 'au' };
const hosts = { eu: 'sonarcloud.io', us: 'sonarqube.us', au: 'sonarqube.au' };
export function cloudReader(config: CloudConfig, token: string): Reader {
  const { organization, project, region } = config;
  requireSafe(Object.hasOwn(hosts, region) && /^[\w.-]{1,100}$/.test(organization) && /^[\w.:-]{1,200}$/.test(project));
  requireSafe(typeof token === 'string' && /^[\w.~-]{8,512}$/.test(token));
  async function get(endpoint: string, params: Record<string, string>, signal: AbortSignal) {
    const url = new URL(`https://${hosts[region]}/api/${endpoint}`);
    url.search = new URLSearchParams(params).toString();
    try {
      const response = await fetch(url, { signal, redirect: 'error', credentials: 'omit', cache: 'no-store',
        headers: { authorization: `Bearer ${token}`, accept: 'application/json' } });
      requireSafe(response.status === 200 && response.body && response.headers.get('content-type')?.includes('application/json'));
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let bytes = 0;
      try {
        while (true) {
          const part = await reader.read();
          if (part.done) break;
          bytes += part.value.length;
          requireSafe(bytes <= 262144);
          chunks.push(part.value);
        }
      } finally { await reader.cancel(); }
      return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch { throw new Error('SonarQube Cloud read failed'); }
  }
  return {
    async task(id, signal) {
      const { task } = await get('ce/task', { id }, signal);
      requireSafe(task?.organization === organization && task.type === 'REPORT' && task.componentKey === project && task.id === id);
      return { task: { id, status: task.status, componentKey: project, analysisId: task.analysisId } };
    },
    async revision(analysisId, signal) {
      const { analyses } = await get('project_analyses/search', { project, ps: '100' }, signal);
      requireSafe(Array.isArray(analyses));
      const matches = analyses.filter(item => item.key === analysisId);
      requireSafe(matches.length === 1 && typeof matches[0].revision === 'string');
      return { analysisId, revision: matches[0].revision, organization, project };
    },
    async gate(analysisId, signal) {
      const { projectStatus } = await get('qualitygates/project_status', { analysisId }, signal);
      requireSafe(projectStatus?.ignoredConditions === false && Array.isArray(projectStatus.conditions) && projectStatus.conditions.length > 0);
      requireSafe(projectStatus.conditions.every((condition: { status: string }) => condition.status === 'OK'));
      return { analysisId, projectStatus: { status: projectStatus.status, ignoredConditions: false } };
    }
  };
}

export function liveSubmission(config: CloudConfig, taskId: string, revision: string): Submission {
  return { source: 'live', project: config.project, organization: config.organization, region: config.region,
    taskId, revision, candidateHash: revision };
}

// Trusted operator boundary. No automatic token discovery, upload or network access on import.
export async function verifySubmission(missionId: string, base: string, patch: Patch, config: CloudConfig,
  taskId: string, token: string, persist: (s: Submission) => void) {
  requireSafe(patch.origin === 'tirion' && patch.execution?.exit === 0 && /^[\w-]{1,128}$/.test(taskId));
  const revision = digest(reconstruct(base, patch));
  const submission = liveSubmission(config, taskId, revision);
  return collectProof(missionId, base, patch, submission, cloudReader(config, token), persist);
}
