# NOVA

**Networked Orchestration for Verified Autonomous Development**

NOVA is a multi-agent software engineering project built using the Omega framework. It is designed to coordinate software development tasks through specialized agents and configurable workflows.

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

## Workflow modes

NOVA currently supports two workflow selections:

- **Read-only:** Selects the analysis and planning workflow without the implementation agents.
- **Implementation:** Selects the workflow containing the Coder, Reviewer, and Verifier stages.

Read-only is the default when no mode is specified.

## Running NOVA

Install dependencies:

```bash
npm install
```

Create the local environment file:

```bash
cp .env.example .env
```

Configure the required environment variables before running NOVA.

Read-only execution:

```bash
npm start -- --run --read-only "Describe the task here"
```

Implementation workflow:

```bash
npm start -- --run --implement "Describe the task here"
```

## Validation

Run the available project checks:

```bash
npm run typecheck
npm run test:routing
npm run validate
npm run framework
npm run check:scaffold
```

The routing tests cover workflow selection, node and edge consistency, final-output routing, and preservation of workflow configuration.

## Sandbox configuration

The configured Omega sandbox uses Docker with:

- Network access disabled.
- Environment inheritance disabled.
- An explicit command allowlist.
- A dedicated workspace.
- A configured execution timeout.

## Model gateway

The project contains a separate gateway implementation under `gateway/`, including its server, Dockerfile, and Compose configuration.

## Development status

The workflow-selection implementation and its five routing tests have passed. TypeScript typechecking, Omega validation, framework checks, and scaffold checks have also passed.

These checks do not establish that complete autonomous multi-agent execution or live model integration has been successfully validated.

## NOVA architecture and execution boundaries

NOVA uses Omega to select between read-only planning and an implementation workflow. The implementation workflow contains Coder, Reviewer, and Verifier stages. Tirion execution is a separate approval-gated host integration.

The Omega worker is configured with Docker isolation, a dedicated workspace, disabled network access, disabled environment inheritance, an explicit command allowlist, and a timeout.

The model gateway exposes restricted authenticated API routes and reads credentials from mounted secret files. Its internal upstream connection uses HTTP, not TLS, and it should remain on trusted Docker networks.

## Setup requirements

- Node.js 22+ and npm

- Docker for the configured worker sandbox

- Omega CLI and project dependencies

- Tirion CLI for the optional Tirion execution integration

- A compatible model endpoint and locally configured credentials

Install dependencies with `npm ci`, then copy `.env.example` to `.env` and configure the required variables. Never commit credentials or `.secrets/`.

## Verification status

Verified: TypeScript typechecking, five workflow routing tests, Omega configuration validation, framework validation (six files, zero warnings or errors), scaffold checks, gateway syntax, and Git whitespace checks.

Not verified: live model routing, live inference, end-to-end autonomous execution, production deployment, or a production security audit.
