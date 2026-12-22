import { EchoModelProvider, OmegaRuntime, ProviderRegistry, SkillRegistry, type AgentSpec } from "@future-agi/omega-core";
import agentJson from "./omega.agent.json" with { type: "json" };
import { createTools } from "./tools.js";
import { reviewedSkills } from "./skills.js";

const agent = agentJson as AgentSpec;
const providers = new ProviderRegistry().register(new EchoModelProvider());
const { tools, guardrailChecks } = createTools();
// The spec's skills are registered too: a spec that declares a skill nothing registers is blocked
// by the agent contract, so the generated app must supply every capability its own spec names.
const skills = new SkillRegistry();
for (const skill of reviewedSkills) {
  skills.register(skill);
}
const runtime = new OmegaRuntime({ providers, tools, skills, guardrailChecks });

const output = await runtime.run(agent, {
  input: "hello from nightguard-ai",
  sessionId: "init-session",
  userId: "local-user",
  workspaceId: "local-workspace"
});

console.log(output.content);
console.error("Next: omega dev opens Studio, where you can run this agent and see each step.");
