import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const json = path => JSON.parse(readFileSync(path, 'utf8'));
const framework = '.omega/framework/nightguard-ai';
const expected = {
  mode: 'docker', network: 'none', inheritEnv: false,
  image: 'sha256:dba9e3fa8d514fdf0a1613121153c664921c1afc95027e234d1f89f7b266a3ec',
  root: '.omega/workspace', containerWorkspaceRoot: '/workspace',
  timeoutMs: 120000, commandAllowlist: ['node']
};

export function checkPolicy(policy) {
  // Reject extra keys as well: env, secretEnv, extra mounts or alternate executables.
  if (!isDeepStrictEqual(policy, expected)) throw new Error('Unapproved Docker sandbox policy');
}

export function loadPolicy() {
  const policy = json('omega.agent.json').sandbox;
  checkPolicy(policy);
  checkPolicy(json(`${framework}/agents/nightguard-ai.json`).sandbox);
  checkPolicy(json('omega.blueprint.json').nodes.find(n => n.kind === 'sandbox')?.config);
  for (const path of ['omega.workflow.json', `${framework}/workflows/nightguard-ai-workflow.json`]) {
    const agents = json(path).nodes.filter(n => n.kind === 'agent');
    if (!agents.length) throw new Error('Missing workflow sandbox');
    for (const node of agents) checkPolicy(node.config.agent.sandbox);
  }
  return policy;
}
