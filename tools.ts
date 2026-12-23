import { jsonObjectSchema, tool } from "@future-agi/omega-core";
import path from "node:path";
import { spawn } from "node:child_process";

const execSchema = jsonObjectSchema({
  command: "string",
  args: ["string"],
  cwd: "string",
  timeoutMs: "integer"
}, { required: ["command", "args", "cwd", "timeoutMs"] });

const tirionSchema = jsonObjectSchema({ prompt: "string" }, { required: ["prompt"] });

const pathSchema = jsonObjectSchema(
  { path: "string" },
  { required: ["path"] }
);

const writeSchema = jsonObjectSchema(
  { path: "string", content: "string" },
  { required: ["path", "content"] }
);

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
    const rootReal = await fs.realpath(root);
    const parent = await fs.realpath(path.dirname(target));
    if (parent !== rootReal && !parent.startsWith(rootReal + path.sep)) throw Error("Parent escapes workspace");
    // Exclusive creation: fail if the target already exists.
    await fs.writeFile(target, input.content, { encoding: "utf8", flag: "wx" });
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
    name: "tirion_execute",
    description: "Run Tirion in Build mode inside the NOVA workspace. Uses model inference and may modify workspace files; only use for explicitly authorized implementation tasks.",
    inputSchema: tirionSchema,
    annotations: {
      title: "Tirion Execute",
      readOnly: false,
      destructive: true,
      idempotent: false,
      risk: "high",
      approval: { mode: "always", reason: "Tirion invokes a model and can modify workspace files." },
      ...common
    },
    async execute(input, context) {
      const args = input as { prompt: string };
      const prompt = args.prompt.trim();
      if (!prompt || prompt.length > 20000) {
        throw new Error("Prompt must contain 1–20000 characters.");
      }

      const cwd = path.resolve(process.cwd(), ".omega/workspace");
      const home = process.env.HOME;
      if (!home) throw new Error("HOME is not configured.");
      const tirionPath = path.join(home, ".local", "bin", "tirion");

      const env: NodeJS.ProcessEnv = {};
      for (const key of [
        "HOME", "LANG", "LC_ALL", "TERM",
        "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME",
        "XDG_STATE_HOME", "XDG_RUNTIME_DIR"
      ]) {
        const value = process.env[key];
        if (value !== undefined) env[key] = value;
      }

      return await new Promise<{ exitCode: number | null; signal: string | null; timedOut: boolean; stdout: string; stderr: string }>((resolve, reject) => {
        const child = spawn(tirionPath, [
          "--prompt", prompt,
          "--mode", "build",
          "--access", "workspace",
          "--shell-sandbox", "required",
          "--prompt-permission-mode", "fail-on-ask",
          "--no-subagents",
          "--max-model-requests", "4",
          "--timeout", "600",
          "--format", "result-json"
        ], { cwd, env, stdio: ["ignore", "pipe", "pipe"] });

        let stdout = "";
        let stderr = "";
        let timedOut = false;
        const timer = setTimeout(() => {
          timedOut = true;
          child.kill("SIGTERM");
        }, 610000);

        const abort = () => child.kill("SIGTERM");
        context.signal?.addEventListener("abort", abort, { once: true });

        child.stdout.setEncoding("utf8");
        child.stderr.setEncoding("utf8");
        child.stdout.on("data", chunk => {
          if (stdout.length < 50000) stdout += String(chunk).slice(0, 50000 - stdout.length);
        });
        child.stderr.on("data", chunk => {
          if (stderr.length < 10000) stderr += String(chunk).slice(0, 10000 - stderr.length);
        });

        child.on("error", error => {
          clearTimeout(timer);
          context.signal?.removeEventListener("abort", abort);
          reject(error);
        });
        child.on("close", (code, signal) => {
          clearTimeout(timer);
          context.signal?.removeEventListener("abort", abort);
          resolve({ exitCode: code, signal, timedOut, stdout, stderr });
        });
      });
    }
  }),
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
        stdin: JSON.stringify({ op: "read", path: safePath(args.path) }),
        timeoutMs: 15000,
        signal: context.signal
      });
      return { exitCode: result.exitCode, content: result.stdout, error: result.stderr };
    }
  }),

  tool({
    name: "terminal_write",
    description: "Create a new UTF-8 file inside the Docker workspace using a relative path. Fails if the target already exists; never overwrites. Parent directory must exist.",
    inputSchema: writeSchema,
    annotations: {
      title: "Terminal Write",
      readOnly: false,
      destructive: true,
      idempotent: false,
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
          path: safePath(args.path),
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
        stdin: JSON.stringify({ op: "list", path: safePath(args.path) }),
        timeoutMs: 15000,
        signal: context.signal
      });
      return { exitCode: result.exitCode, entries: result.stdout, error: result.stderr };
    }
  })
];
