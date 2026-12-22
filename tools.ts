import { jsonObjectSchema, tool } from "@future-agi/omega-core";
import path from "node:path";

const execSchema = jsonObjectSchema({
  command: "string",
  args: ["string"],
  cwd: "string",
  timeoutMs: "integer"
}, { required: ["command", "args", "cwd", "timeoutMs"] });

const pathSchema = jsonObjectSchema({
  path: "string"
});

const writeSchema = jsonObjectSchema({
  path: "string",
  content: "string"
});

const ROOT = "/workspace";

function safePath(value: string): string {
  if (!value || path.isAbsolute(value)) {
    throw new Error("Use a non-empty relative workspace path.");
  }

  const resolved = path.resolve(ROOT, value);
  if (resolved !== ROOT && !resolved.startsWith(ROOT + path.sep)) {
    throw new Error("Path escapes the workspace.");
  }
  return path.relative(ROOT, resolved) || ".";
}

const nodeScript = `
const fs = require("node:fs/promises");
const path = require("node:path");
const root = "/workspace";
const input = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
const target = path.resolve(root, input.path);
if (target !== root && !target.startsWith(root + path.sep)) throw Error("Path escapes workspace");
(async () => {
  if (input.op === "read") {
    const real = await fs.realpath(target);
    if (real !== root && !real.startsWith(root + path.sep)) throw Error("Symlink escapes workspace");
    const stat = await fs.stat(real);
    if (!stat.isFile()) throw Error("Path is not a file");
    const content = await fs.readFile(real, "utf8");
    process.stdout.write(content);
  } else if (input.op === "list") {
    const real = await fs.realpath(target);
    if (real !== root && !real.startsWith(root + path.sep)) throw Error("Symlink escapes workspace");
    const entries = await fs.readdir(real, { withFileTypes: true });
    process.stdout.write(JSON.stringify(entries.map(e => ({
      name: e.name,
      type: e.isDirectory() ? "directory" : e.isFile() ? "file" : "other"
    }))));
  } else if (input.op === "write") {
    const parent = await fs.realpath(path.dirname(target));
    if (parent !== root && !parent.startsWith(root + path.sep)) throw Error("Parent escapes workspace");
    await fs.writeFile(target, input.content, { encoding: "utf8", flag: "w" });
    process.stdout.write("File written successfully.");
  }
})().catch(e => { process.stderr.write(e.message); process.exitCode = 1; });
`;

const common = {
  provenance: { kind: "local" as const, source: "NOVA Docker sandbox" },
  evidence: {
    required: true,
    kinds: ["argument_keys", "content_preview"] as const,
    maxPreviewChars: 1200
  }
};

export const scaffoldTools = [
  tool({
    name: "terminal_exec",
    description: "Execute an allowlisted command inside the isolated Docker workspace.",
    inputSchema: execSchema,
    annotations: {
      title: "Terminal Exec",
      readOnly: false,
      destructive: true,
      idempotent: false,
      risk: "high",
      approval: { mode: "always", reason: "Command execution can modify workspace files." },
      ...common
    },
    async execute(input, context) {
      const args = input as { command: string; args: string[]; cwd: string; timeoutMs: number };
      const cwd = safePath(args.cwd);
      const result = await context.sandbox.run({
        command: args.command,
        args: args.args,
        cwd,
        timeoutMs: Math.min(Math.max(Number(args.timeoutMs), 1000), 120000),
        signal: context.signal,
        maxOutputBytes: 20000
      });
      return {
        exitCode: result.exitCode,
        stdout: result.stdout,
        stderr: result.stderr,
        timedOut: result.timedOut
      };
    }
  }),

  tool({
    name: "terminal_read",
    description: "Read a UTF-8 file inside the Docker workspace.",
    inputSchema: pathSchema,
    annotations: {
      title: "Terminal Read",
      readOnly: true,
      destructive: false,
      idempotent: true,
      risk: "low",
      approval: { mode: "never", reason: "Read-only workspace operation." },
      ...common
    },
    async execute(input, context) {
      const args = input as { path: string };
      const result = await context.sandbox.run({
        command: "node",
        args: ["-e", nodeScript],
        stdin: JSON.stringify({ op: "read", path: args.path }),
        timeoutMs: 15000,
        signal: context.signal
      });
      return { exitCode: result.exitCode, content: result.stdout, error: result.stderr };
    }
  }),

  tool({
    name: "terminal_write",
    description: "Write a UTF-8 file inside the Docker workspace. Parent directory must exist.",
    inputSchema: writeSchema,
    annotations: {
      title: "Terminal Write",
      readOnly: false,
      destructive: true,
      idempotent: true,
      risk: "high",
      approval: { mode: "always", reason: "Writing changes workspace files." },
      ...common
    },
    async execute(input, context) {
      const args = input as { path: string; content: string };
      const result = await context.sandbox.run({
        command: "node",
        args: ["-e", nodeScript],
        stdin: JSON.stringify({
          op: "write",
          path: args.path,
          content: args.content
        }),
        timeoutMs: 15000,
        signal: context.signal
      });
      return { exitCode: result.exitCode, output: result.stdout, error: result.stderr };
    }
  }),

  tool({
    name: "terminal_list",
    description: "List files and directories inside the Docker workspace.",
    inputSchema: pathSchema,
    annotations: {
      title: "Terminal List",
      readOnly: true,
      destructive: false,
      idempotent: true,
      risk: "low",
      approval: { mode: "never", reason: "Read-only workspace operation." },
      ...common
    },
    async execute(input, context) {
      const args = input as { path: string };
      const result = await context.sandbox.run({
        command: "node",
        args: ["-e", nodeScript],
        stdin: JSON.stringify({ op: "list", path: args.path }),
        timeoutMs: 15000,
        signal: context.signal
      });
      return { exitCode: result.exitCode, entries: result.stdout, error: result.stderr };
    }
  })
];
