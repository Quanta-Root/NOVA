export type RunMode = "read-only" | "implement";

type WorkflowNode = {
  id: string;
  config?: Record<string, unknown>;
  [key: string]: unknown;
};

type WorkflowEdge = {
  id: string;
  source: string;
  target: string;
  [key: string]: unknown;
};

type WorkflowDefinition = {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  [key: string]: unknown;
};

const NODE_IDS: Record<RunMode, string[]> = {
  "read-only": [
    "input", "coordinator_plan", "planner",
    "coordinator_readonly_final", "final"
  ],
  implement: [
    "input", "coordinator_plan", "planner", "coder",
    "reviewer", "verifier", "coordinator_final", "final"
  ]
};

const EDGE_IDS: Record<RunMode, string[]> = {
  "read-only": [
    "input-coordinator", "coordinator-planner",
    "planner-readonly-final", "readonly-final-output"
  ],
  implement: [
    "input-coordinator", "coordinator-planner", "planner-coder",
    "coder-reviewer", "reviewer-verifier",
    "verifier-coordinator", "coordinator-final"
  ]
};

export function selectWorkflow<T extends WorkflowDefinition>(
  workflow: T,
  mode: RunMode
): T {
  const allowedNodes = new Set(NODE_IDS[mode]);
  const allowedEdges = new Set(EDGE_IDS[mode]);

  return {
    ...workflow,
    nodes: workflow.nodes
      .filter(node => allowedNodes.has(node.id))
      .map(node =>
        node.id === "final"
          ? {
              ...node,
              config: {
                ...node.config,
                inputFrom: mode === "implement"
                  ? "nodes.coordinator_final.content"
                  : "nodes.coordinator_readonly_final.content"
              }
            }
          : node
      ),
    edges: workflow.edges.filter(edge => allowedEdges.has(edge.id))
  } as T;
}
