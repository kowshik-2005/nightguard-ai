import { AgentWorkflowRunner, EchoModelProvider, OmegaRuntime, ProviderRegistry, SkillRegistry, parseAgentWorkflow } from '@future-agi/omega-core';
import { createTools } from '../tools.js';
import { reviewedSkills } from '../skills.js';
import workflow from '../omega.workflow.json' with { type: 'json' };
import { loadPolicy } from './sandbox-policy.mjs';

loadPolicy();
const providers = new ProviderRegistry().register(new EchoModelProvider());
const skills = new SkillRegistry();
for (const skill of reviewedSkills) skills.register(skill);
const { tools, guardrailChecks } = createTools();
const runner = new AgentWorkflowRunner({
  runtime: new OmegaRuntime({ providers, skills, tools, guardrailChecks }),
  onEvent({ kind, workflowRunId, traceId }) {
    console.log(JSON.stringify({ kind, workflowRunId, traceId }));
  }
});
const { id, traceId, status } = await runner.run(parseAgentWorkflow(workflow), { input: 'hello' });
console.log(JSON.stringify({ id, traceId, status }));
if (status !== 'succeeded') process.exitCode = 1;
