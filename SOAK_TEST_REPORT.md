# NOVA — Six-Hour Unattended Test Report

## Test summary

- Date: 23 December 2026
- Start: 03:45:21 IST
- Completion: 09:45:24 IST
- Duration: 6 hours and 3 seconds
- Result: Completed
- Mode: Read-only workflow execution
- Scheduled workflow runs: 3
- Successful workflow runs: 3

## Workflow evidence

| Run | Start (IST) | Result | Agents observed |
|---|---|---|---|
| 1 | 03:45:21 | PASSED | Coordinator, Planner |
| 2 | 05:45:57 | PASSED | Coordinator, Planner |
| 3 | 07:45:37 | PASSED | Coordinator, Planner |

All three logs contain a final output node with status `succeeded`.

## Observed workflow nodes

- input
- coordinator_plan
- planner
- coordinator_readonly_final
- final

## Unattended execution

The controller recorded periodic heartbeats throughout the
six-hour monitoring window and recorded:

`SIX-HOUR TEST COMPLETED`

## Evidence integrity

SHA256 verification succeeded for:

- workflow-1.log
- workflow-2.log
- workflow-3.log
- timeline.log

Original evidence directory:

`evidence/soak-test-2026-12-23/`

## Scope and limitations

This test exercised the read-only Coordinator and Planner
workflow. It does not establish that Coder, Reviewer or
Verifier executed during these runs.

The test demonstrates six-hour unattended monitoring with
three successful periodic workflow executions. It does not
represent a single continuously executing workflow for six hours.
