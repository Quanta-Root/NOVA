import test from "node:test";
import assert from "node:assert/strict";
import { scaffoldTools } from "./tools.js";
import { novaAgents } from "./agents.js";

const byName = (name: string) => {
  const found = scaffoldTools.find(tool => tool.name === name);
  assert.ok(found, `Missing tool: ${name}`);
  return found;
};

test("all tools reject additional input properties", () => {
  for (const tool of scaffoldTools) {
    assert.equal(tool.inputSchema.additionalProperties, false, tool.name);
  }
});

test("read-only tools never require approval", () => {
  for (const name of ["terminal_read", "terminal_list"]) {
    const tool = byName(name);
    assert.equal(tool.annotations.readOnly, true);
    assert.equal(tool.annotations.approval.mode, "never");
    assert.equal(tool.annotations.risk, "low");
  }
});

test("implementation tools require approval", () => {
  for (const name of ["terminal_exec", "terminal_write", "tirion_execute"]) {
    const tool = byName(name);
    assert.equal(tool.annotations.readOnly, false);
    assert.equal(tool.annotations.approval.mode, "always");
    assert.equal(tool.annotations.risk, "high");
  }
});

test("tool idempotency annotations match operation semantics", () => {
  assert.equal(byName("terminal_read").annotations.idempotent, true);
  assert.equal(byName("terminal_list").annotations.idempotent, true);
  assert.equal(byName("terminal_exec").annotations.idempotent, false);
  assert.equal(byName("terminal_write").annotations.idempotent, false);
  assert.equal(byName("tirion_execute").annotations.idempotent, false);
});

test("only coder receives implementation tools", () => {
  const coder = novaAgents.find(agent => agent.id === "nova-coder");
  assert.ok(coder);

  for (const agent of novaAgents.filter(a => a.id !== "nova-coder")) {
    assert.ok(!agent.tools.includes("terminal_write"), agent.id);
    assert.ok(!agent.tools.includes("tirion_execute"), agent.id);
  }

  assert.ok(coder.tools.includes("terminal_write"));
  assert.ok(coder.tools.includes("tirion_execute"));
});

test("verifier can execute checks but cannot modify files", () => {
  const verifier = novaAgents.find(agent => agent.id === "nova-verifier");
  assert.ok(verifier);
  assert.ok(verifier.tools.includes("terminal_exec"));
  assert.ok(verifier.tools.includes("terminal_read"));
  assert.ok(verifier.tools.includes("terminal_list"));
  assert.ok(!verifier.tools.includes("terminal_write"));
  assert.ok(!verifier.tools.includes("tirion_execute"));
});

test("all agents have unique IDs and valid tool references", () => {
  const ids = novaAgents.map(agent => agent.id);
  assert.equal(new Set(ids).size, ids.length);

  for (const agent of novaAgents) {
    for (const name of agent.tools) {
      assert.ok(
        scaffoldTools.some(tool => tool.name === name),
        `${agent.id} references unknown tool ${name}`
      );
    }
  }
});

test("terminal execution timeout is clamped to 1–120 seconds", async () => {
  const tool = byName("terminal_exec");
  const calls: Array<{ timeoutMs: number; cwd: string }> = [];

  const context = {
    sandbox: {
      run: async (input: { timeoutMs: number; cwd: string }) => {
        calls.push(input);
        return { exitCode: 0, stdout: "", stderr: "", timedOut: false };
      }
    },
    signal: undefined
  };

  await tool.execute(
    { command: "node", args: ["--version"], cwd: ".", timeoutMs: 500 },
    context as never
  );

  await tool.execute(
    { command: "node", args: ["--version"], cwd: ".", timeoutMs: 999999 },
    context as never
  );

  assert.deepEqual(calls.map(call => call.timeoutMs), [1000, 120000]);
  assert.deepEqual(calls.map(call => call.cwd), [".", "."]);
});

test("terminal execution rejects absolute and escaping paths before sandbox access", async () => {
  const tool = byName("terminal_exec");
  let calls = 0;

  const context = {
    sandbox: {
      run: async () => {
        calls++;
        return { exitCode: 0, stdout: "", stderr: "", timedOut: false };
      }
    },
    signal: undefined
  };

  for (const cwd of ["/etc", "../outside", "../../workspace-escape"]) {
    await assert.rejects(
      tool.execute(
        { command: "node", args: [], cwd, timeoutMs: 5000 },
        context as never
      )
    );
  }

  assert.equal(calls, 0);
});

test("terminal read and write reject escaping paths before sandbox access", async () => {
  let calls = 0;

  const context = {
    sandbox: {
      run: async () => {
        calls++;
        return { exitCode: 0, stdout: "", stderr: "" };
      }
    },
    signal: undefined
  };

  for (const name of ["terminal_read", "terminal_write", "terminal_list"]) {
    const tool = byName(name);

    await assert.rejects(
      tool.execute(
        name === "terminal_write"
          ? { path: "../outside.txt", content: "test" }
          : { path: "../outside" },
        context as never
      )
    );
  }

  assert.equal(calls, 0);
});

test("terminal read passes only a validated relative path to sandbox", async () => {
  const tool = byName("terminal_read");
  let received: Record<string, unknown> | undefined;

  const context = {
    sandbox: {
      run: async (input: Record<string, unknown>) => {
        received = input;
        return { exitCode: 0, stdout: "test content", stderr: "" };
      }
    },
    signal: undefined
  };

  const result = await tool.execute(
    { path: "src/index.ts" },
    context as never
  );

  assert.equal(received?.command, "node");
  assert.equal(received?.timeoutMs, 15000);
  assert.equal(
    JSON.parse(String(received?.stdin)).path,
    "src/index.ts"
  );
  assert.equal(result.content, "test content");
});
