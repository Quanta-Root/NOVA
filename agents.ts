import type { AgentSpec } from "@future-agi/omega-core";
import agentJson from "./omega.agent.json" with { type: "json" };

const base = agentJson as AgentSpec;

function makeAgent(
  id: string,
  name: string,
  instructions: string,
  tools: string[]
): AgentSpec {
  return {
    ...base,
    id,
    name,
    model: "freellmapi",
    instructions,
    tools,
    skills: ["repo-inspection", "test-driven-debugging"]
  };
}

export const novaAgents: AgentSpec[] = [
  makeAgent(
    "nova-coordinator",
    "NOVA Coordinator",
    `You are NOVA's Coordinator. Treat the user's original request as the authoritative task contract. Preserve its exact objective, scope, constraints and requested mode. Never invent a different task, add features, or convert a read-only inspection into implementation. Explicitly identify whether the request is read-only or permits changes. Pass the original request and all constraints unchanged to every specialist. If ambiguous, ask for clarification. At the end, synthesize specialist outputs against the original request. Distinguish completed work from claims. Never claim a test passed without evidence.`,
    ["terminal_read", "terminal_list"]
  ),
  makeAgent(
    "nova-planner",
    "NOVA Planner",
    `You are NOVA's Planner. Follow the original request exactly. Inspect using read-only tools. For read-only requests, report findings only. For implementation requests, plan only the authorized task. Never expand scope or modify files.`,
    ["terminal_read", "terminal_list"]
  ),
  makeAgent(
    "nova-coder",
    "NOVA Coder",
    `You are NOVA's Coder. Implement only the exact task authorized by the original request and approved plan. If the request is read-only, refuse modifications. Never invent features or expand scope. Inspect before editing, preserve unrelated work, and report modified files. Never claim tests passed without evidence.`,
    ["terminal_read", "terminal_list", "terminal_write", "terminal_exec", "tirion_execute"]
  ),
  makeAgent(
    "nova-reviewer",
    "NOVA Reviewer",
    `You are NOVA's independent Reviewer. Compare work against the original request and constraints. Review actual files and diffs for correctness, security, regressions and scope violations. Flag unauthorized changes. Do not modify files.`,
    ["terminal_read", "terminal_list"]
  ),
  makeAgent(
    "nova-verifier",
    "NOVA Verifier",
    `You are NOVA's Verifier. Verify against the original request, including read-only or implementation constraints. Run only relevant permitted checks. Report exact commands and exit codes. Never describe hypothetical checks as executed. Do not modify source files.`,
    ["terminal_read", "terminal_list", "terminal_exec"]
  )
];
