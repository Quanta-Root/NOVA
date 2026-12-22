import test from "node:test";
import assert from "node:assert/strict";
import workflow from "./omega.workflow.json" with { type: "json" };
import { selectWorkflow } from "./workflow-selection.js";

test("read-only excludes all implementation agents", () => {
  const result = selectWorkflow(workflow, "read-only");
  const ids = result.nodes.map(node => node.id);

  assert.ok(ids.includes("coordinator_readonly_final"));
  assert.ok(!ids.includes("coder"));
  assert.ok(!ids.includes("reviewer"));
  assert.ok(!ids.includes("verifier"));
  assert.ok(!ids.includes("coordinator_final"));
});

test("implementation includes the implementation pipeline", () => {
  const result = selectWorkflow(workflow, "implement");
  const ids = result.nodes.map(node => node.id);

  for (const id of ["coder", "reviewer", "verifier", "coordinator_final"]) {
    assert.ok(ids.includes(id), `Missing ${id}`);
  }
  assert.ok(!ids.includes("coordinator_readonly_final"));
});

test("all selected edges connect selected nodes", () => {
  for (const mode of ["read-only", "implement"] as const) {
    const result = selectWorkflow(workflow, mode);
    const ids = new Set(result.nodes.map(node => node.id));

    for (const edge of result.edges) {
      assert.ok(ids.has(edge.source), `${mode}: missing source ${edge.source}`);
      assert.ok(ids.has(edge.target), `${mode}: missing target ${edge.target}`);
    }
  }
});

test("final output reads from the correct synthesis node", () => {
  const readOnly = selectWorkflow(workflow, "read-only");
  const implement = selectWorkflow(workflow, "implement");

  assert.equal(
    readOnly.nodes.find(node => node.id === "final")?.config?.inputFrom,
    "nodes.coordinator_readonly_final.content"
  );
  assert.equal(
    implement.nodes.find(node => node.id === "final")?.config?.inputFrom,
    "nodes.coordinator_final.content"
  );
});

test("workflow entry and output configuration are preserved", () => {
  for (const mode of ["read-only", "implement"] as const) {
    const result = selectWorkflow(workflow, mode);
    assert.deepEqual(result.entryNodeIds, workflow.entryNodeIds);
    assert.equal(result.outputNodeId, workflow.outputNodeId);
  }
});
