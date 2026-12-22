# Security Policy

## Scope

NOVA is an actively developed multi-agent software engineering project. Its controls reduce risk but do not guarantee security against malicious prompts, compromised dependencies, host compromise, or provider-side risks.

## Reporting vulnerabilities

Report vulnerabilities privately to the repository maintainers. Do not publish credentials, tokens, private keys, or exploitable details in public issues. Include the affected component, reproduction steps, impact, and suggested mitigation. Only test systems you own or are authorized to assess.

## Secrets

- Keep `.env`, `.secrets/`, provider credentials, and Tirion authentication data local.
- Never commit tokens, API keys, private keys, session data, or credential-bearing logs.
- Use `.env.example` for variable names and non-secret placeholders.
- Rotate credentials if exposure is suspected.
- Treat prompts and model outputs as potentially sensitive.

## Execution boundaries

### Omega Docker worker

The configured worker uses Docker, a dedicated `.omega/workspace`, disabled network access, disabled environment inheritance, an explicit command allowlist, and an execution timeout.

These controls reduce access but do not replace host security, Docker isolation maintenance, or dependency review.

### Tirion integration

`tirion_execute` is a high-risk tool requiring approval. It launches the Tirion CLI from the host process with workspace-scoped access, required shell sandboxing, subagents disabled, bounded model requests, and a timeout.

This is separate from the Omega Docker worker. Do not assume Tirion itself runs inside that container. Review Tirion's host and sandbox configuration before enabling execution.

### Model gateway

The gateway requires a bearer token for model API routes, restricts routes and the permitted model alias, limits request size, and reads credentials from mounted secret files. Its container runs as a non-root user with a read-only filesystem, dropped capabilities, and `no-new-privileges`.

The gateway-to-upstream connection currently uses HTTP over Docker networking, not TLS. Use only on a trusted, appropriately isolated Docker network. Do not expose it to untrusted networks without additional transport security and deployment controls.

The `/health` endpoint is unauthenticated and does not verify upstream model availability.

## Operational guidance

- Review workflow and tool permission changes.
- Require approval for model-backed or file-modifying operations.
- Avoid logging prompts, request bodies, tokens, or credentials.
- Back up important workspace data before implementation runs.
- Keep dependencies updated.
- Review provider terms and data-retention policies before sending sensitive information.

## Known limitations

- Static validation does not prove runtime isolation or end-to-end security.
- Live model routing and inference require separate verification.
- Host-launched Tirion has a different trust boundary from the Docker worker.
- Internal gateway HTTP traffic is not TLS-encrypted.
- No production security audit or penetration test is claimed.
