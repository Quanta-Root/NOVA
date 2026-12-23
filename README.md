# NOVA

**Networked Orchestration for Verified Autonomous Development**

NOVA is a multi-agent software engineering project built using the Omega framework. It coordinates software development tasks through specialized agents and configurable workflows.

## Project structure

```text
NOVA/
├── agents.ts
├── tools.ts
├── skills.ts
├── quickstart.ts
├── workflow-selection.ts
├── workflow-selection.test.ts
├── omega.agent.json
├── omega.workflow.json
├── omega.blueprint.json
├── omega.capabilities.json
├── omega.eval.json
├── omega.simulation.json
├── gateway/
├── scripts/
├── Dockerfile
├── package.json
├── package-lock.json
├── tsconfig.json
├── .env.example
└── README.md
```

## Requirements

For installation and local validation:

- Node.js 22+
- npm
- Git

Additional requirements for optional integrations:

- Docker for the configured worker sandbox.
- A compatible model endpoint and credentials for live model execution.
- Tirion CLI for the optional Tirion execution integration.

## Clone and install

```bash
git clone https://github.com/Quanta-Root/NOVA.git
cd NOVA
npm ci
cp .env.example .env
```

The `.env` file is required by the startup command, but model credentials are not required for local validation.

Never commit `.env`, credentials, or `.secrets/`.

## Verify the installation

Run:

```bash
npm start
```

Without the `--run` argument, NOVA prints its execution instructions and exits. It does not start a model request.

Run the project checks:

```bash
npm run typecheck
npm run test:routing
npm run validate
npm run framework
npm run check:scaffold
```

These checks cover TypeScript, workflow selection, Omega configuration, framework validation, and scaffold checks.

## Workflow modes

NOVA currently supports two workflow selections:

- **Read-only:** Selects the analysis and planning workflow without implementation agents.
- **Implementation:** Selects the workflow containing the Coder, Reviewer, and Verifier stages.

Read-only is the default when no mode is specified.

## Running with a model

Live execution requires a compatible model endpoint and locally configured credentials.

Configure the relevant variables in `.env`:

```dotenv
OMEGA_MODEL_API_KEY=
OMEGA_MODEL_BASE_URL=
OMEGA_MODEL=
```

Then choose a workflow mode:

Read-only:

```bash
npm start -- --run --read-only "Describe the task here"
```

Implementation:

```bash
npm start -- --run --implement "Describe the task here"
```

Only run implementation tasks when you understand and approve the requested changes and the configured tool permissions.

## Sandbox configuration

The configured Omega worker uses Docker isolation with:

- Network access disabled.
- Environment inheritance disabled.
- An explicit command allowlist.
- A dedicated workspace.
- A configured execution timeout.

Docker is needed for the configured worker sandbox, not for the basic installation and static validation checks.

## Optional integrations

### Tirion

Tirion execution is a separate approval-gated host integration. It is not required for cloning the repository or running the basic validation checks.

### Model gateway

The `gateway/` directory contains a separate authenticated model gateway implementation.

Its Compose configuration expects:

- A built `nova-model-gateway:latest` image.
- The external Docker networks `nova_model_internal` and `nova_tirion_internal`.
- An upstream service reachable as `freellmapi`.
- Local secret files at `.secrets/upstream_api_key` and `.secrets/gateway_token`.

The gateway uses an internal HTTP upstream connection, not TLS. Keep it restricted to trusted Docker networks. Do not expose it directly to the public internet without an appropriate security review.

The gateway is an advanced, optional integration. It is not part of the basic clone-and-validate procedure.

## Development status

The workflow-selection implementation and its five routing tests have passed.

TypeScript typechecking, Omega validation, framework checks, and scaffold checks have also passed.

**Verified:**
- Clean GitHub clone and dependency installation.
- TypeScript typechecking.
- Five workflow routing tests.
- Omega configuration validation.
- Framework validation.
- Scaffold checks.
- Gateway syntax and Git whitespace checks.

**Not yet verified:**
- Live model routing.
- Live model inference.
- End-to-end autonomous multi-agent execution.
- Production deployment.
- Independent production security audit.

Passing the local checks does not establish that complete autonomous execution or live model integration works.

## Contributing and reporting issues

External testers are welcome to clone the repository, run the validation commands, and report reproducible issues.

When reporting a problem, include:

- Operating system and Node.js version.
- The command that failed.
- The relevant error output.
- Steps to reproduce the issue.

Do not include API keys, tokens, `.env` contents, or other secrets in issue reports.

## Role-Based Multi-LLM Orchestration

NOVA is designed to support different Large Language Models (LLMs) for
different specialized agent roles.

Instead of depending on a single AI model for the entire engineering
workflow, NOVA aims to let each agent use the model best suited to its
responsibilities.

### Role-based model assignment

| Agent | Responsibility | Model selection |
|---|---|---|
| Coordinator | Orchestration and reasoning | Independently configurable |
| Planner | Task decomposition and planning | Independently configurable |
| Coder | Code generation and implementation | Independently configurable |
| Reviewer | Critical analysis and code review | Independently configurable |
| Verifier | Test execution and evidence verification | Independently configurable |

### Design principles

- **Model independence:** Each agent can be configured with a different LLM.
- **Role-based allocation:** Models are selected according to the agent's responsibilities.
- **Provider flexibility:** Support different providers and compatible model endpoints.
- **Independent configuration:** Changing one agent's model should not require changing the others.
- **Evidence-based selection:** Model assignments should be evaluated through task-specific benchmarks.

### Current implementation status

NOVA currently runs its five registered agents using Gemini.
Independent per-agent model assignment is an architectural direction
and will be implemented and validated separately.

The goal is simple: use the right AI model for the right job.
