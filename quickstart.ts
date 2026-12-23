import {
  ChatCompletionsCompatibleProvider,
  ProviderRegistry,
  SkillRegistry,
  ToolRegistry,
  createOmega,
  type OmegaWorkflowLike
} from "@future-agi/omega-core";

import workflowJson from "./omega.workflow.json" with { type: "json" };
import { selectWorkflow } from "./workflow-selection.js";

import { novaAgents } from "./agents.js";
import { scaffoldTools } from "./tools.js";
import { scaffoldSkills } from "./skills.js";

const args = process.argv.slice(2);

if (args[0] !== "--run") {
  console.log('NOVA is configured. To execute: npm start -- --run [--read-only|--implement] "your task"');
  process.exit(0);
}

const runArgs = args.slice(1);
const modeFlag =
  runArgs[0] === "--implement" || runArgs[0] === "--read-only"
    ? runArgs.shift()
    : undefined;

const mode = modeFlag === "--implement" ? "implement" : "read-only";
const userInput = runArgs.join(" ").trim();

if (!userInput) {
  throw new Error("Provide a task after --run and the optional mode flag.");
}

const selectedWorkflow = selectWorkflow(workflowJson, mode);

console.log(`NOVA mode: ${mode}`);

const apiKey = process.env.OMEGA_MODEL_API_KEY;
const baseUrl = process.env.OMEGA_MODEL_BASE_URL;
const model = process.env.OMEGA_MODEL;

if (!apiKey || !baseUrl || !model) {
  throw new Error("Missing required model configuration in .env");
}

const provider = new ChatCompletionsCompatibleProvider({
  id: "gemini",
  model,
  baseUrl,
  apiKey,
  toolChoiceNoneAsText: true
});

function capProviderOutput(
  source: ChatCompletionsCompatibleProvider,
  limit: number
): ChatCompletionsCompatibleProvider {
  const capped = Object.create(source) as ChatCompletionsCompatibleProvider;

  const cap = (
    request: Parameters<ChatCompletionsCompatibleProvider["generate"]>[0]
  ) => ({
    ...request,
    maxOutputTokens: Math.min(request.maxOutputTokens ?? limit, limit)
  });

  Object.defineProperty(capped, "generate", {
    value: (request: Parameters<ChatCompletionsCompatibleProvider["generate"]>[0]) =>
      source.generate(cap(request))
  });

  Object.defineProperty(capped, "stream", {
    value: (request: Parameters<ChatCompletionsCompatibleProvider["stream"]>[0]) =>
      source.stream(cap(request))
  });

  return capped;
}

const providers = new ProviderRegistry().register(
  capProviderOutput(provider, 768)
);

const tools = new ToolRegistry();
for (const tool of scaffoldTools) {
  tools.register(tool);
}

const skills = new SkillRegistry();
for (const skill of scaffoldSkills) {
  skills.register(skill);
}

const app = createOmega({
  providers,
  tools,
  skills,
  agents: novaAgents,
  defaultAgent: "nova-coordinator",
  approveTool: (request, context) => {
    const deny = (reason: string) => ({
      approved: false,
      reason,
      reviewerId: "nova-smoke-test-policy"
    });

    if (mode !== "implement") {
      return deny("Approval denied: this run is read-only.");
    }

    const args = request.arguments;

    if (
      context.agent.id === "nova-verifier" &&
      request.toolName === "terminal_exec"
    ) {
      if (
        args.command !== "npm" ||
        !Array.isArray(args.args) ||
        args.args.length !== 2 ||
        args.args[0] !== "run" ||
        args.args[1] !== "typecheck" ||
        args.cwd !== "." ||
        typeof args.timeoutMs !== "number" ||
        !Number.isInteger(args.timeoutMs) ||
        args.timeoutMs < 1000 ||
        args.timeoutMs > 120000
      ) {
        return deny("Approval denied: Verifier may run only npm run typecheck from the workspace root.");
      }

      return {
        approved: true,
        reason: "Authorized exact workspace typecheck for independent verification.",
        reviewerId: "nova-verifier-typecheck-policy"
      };
    }

    if (context.agent.id !== "nova-coder") {
      return deny("Approval denied: only nova-coder may write.");
    }

    if (request.toolName !== "terminal_write") {
      return deny("Approval denied: Coder may use terminal_write only.");
    }

    if (
      args.path !== "NOVA_GEMINI_E2E_PROOF_FINAL_20261223.md" ||
      typeof args.content !== "string" ||
      args.content.length > 12000
    ) {
      return deny("Approval denied: only a bounded write to NOVA_GEMINI_E2E_PROOF_FINAL_20261223.md is permitted.");
    }

    return {
      approved: true,
      reason: "Authorized creation of the fresh NOVA E2E proof artifact.",
      reviewerId: "nova-e2e-proof-policy"
    };
  }
});

const output = await app.runWorkflow(selectedWorkflow as unknown as OmegaWorkflowLike, userInput, {
  sessionId: `nova-${Date.now()}`,
  userId: "local-user",
  workspaceId: "local-workspace",
  maxSupersteps: 20
});

console.log(JSON.stringify(output, null, 2));
