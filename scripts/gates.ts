import { EchoModelProvider, EvalRunner, OmegaRuntime, ProviderRegistry, SkillRegistry, SimulationRunner, parseAgentSpec, parseEvalSuite, parseSimulationScenario } from '@future-agi/omega-core';
import { createTools } from '../tools.js';
import { reviewedSkills } from '../skills.js';
import agentJson from '../omega.agent.json' with { type: 'json' };
import suite from '../omega.eval.json' with { type: 'json' };
import scenario from '../omega.simulation.json' with { type: 'json' };
import { loadPolicy } from './sandbox-policy.mjs';

loadPolicy();
function options() {
  const providers = new ProviderRegistry().register(new EchoModelProvider());
  const skills = new SkillRegistry();
  for (const skill of reviewedSkills) skills.register(skill);
  const { tools, guardrailChecks } = createTools();
  return { runtime: new OmegaRuntime({ providers, tools, skills, guardrailChecks }), agent: parseAgentSpec(agentJson) };
}
const evaluation = await new EvalRunner(options()).runSuite(parseEvalSuite(suite));
const simulation = await new SimulationRunner(options()).runScenario(parseSimulationScenario(scenario));
for (const result of [evaluation, simulation]) {
  console.log(JSON.stringify({ id: result.id, passed: result.passed, score: result.score }));
  if (!result.passed) process.exitCode = 1;
}
