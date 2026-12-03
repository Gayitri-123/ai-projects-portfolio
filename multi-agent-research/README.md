# research-agents

A multi-agent system on the Claude API. It breaks an objective down into research tasks, gathers evidence from the web, checks conflicting claims, analyzes what it found, and recommends a decision in which every point cites its evidence. A human approves the work at three checkpoints, and what the team learns carries over to later runs.

```
            ┌──────────── long-term memory (SQLite + FTS5) ◄───────────────┐
            ▼                                                              │
 objective ─► Planner ─► [GATE: plan] ─► Researchers (parallel waves) ─►  Verifier
                 ▲ revise                 web_search · web_fetch ·         claim map → adjudicate
                 └───────────┘            record_evidence · search_memory  conflicts with fresh research
                                                   │                        │
                                                   ▼                        ▼
                                            Evidence ledger ◄────── [GATE: evidence] (revise → follow-up task)
                                                   │
                                                   ▼
                     Analyst (code execution) ─► Decider ─► citation check ─► [GATE: decision] ─► Curator ─► report.md
                                                    ▲  repair loop  │
                                                    └───────────────┘
```

## Agents

| Agent | Job | Tools | Output |
|---|---|---|---|
| **Planner** | Breaks the objective into a graph of research tasks, using what memory already holds | none | `Plan`, checked for unknown ids and cycles |
| **Researcher** (one per task, run in parallel) | Answers one question and records each finding with a verbatim quote and its URL | `web_search`, `web_fetch`, `record_evidence`, `search_memory` | summary citing `[E#]` |
| **Verifier** | Groups evidence into claims, labels each corroborated / single-source / conflicted / refuted, then runs a separate fact-checker on each conflict | `web_search`, `web_fetch`, `record_evidence` | `VerificationReport`. The losing side of a conflict is marked **disputed** in the ledger |
| **Analyst** | Turns verified evidence into quantified insights | `code_execution` | `Analysis` |
| **Decider** | Recommends a decision, with options, risks and assumptions | none | `Decision` |
| **Curator** | Stores verified facts, the decision, and reusable lessons in memory | none | rows in `memory.db` |

## How "evidence-backed" is enforced in code (not only in prompts)

1. **No invented sources.** `record_evidence` rejects any URL that a `web_search` or `web_fetch` call in that agent's session did not actually return.
2. **No invented quotes.** If the page was fetched as text, the quote must appear in it word for word.
3. **Conflicts are settled, not averaged.** Adjudicated conflicts mark the losing evidence as `DISPUTED`, and later agents are shown that flag.
4. **Citation check.** `validate_decision` requires every rationale point, pro, con and risk to cite at least one evidence id that exists and is not disputed. If the check fails, the errors go back to the Decider for repair, up to `max_decision_repairs` times. Anything still failing is shown at the decision checkpoint and in the report.
5. **Ids are cleaned.** Evidence ids that the model invents in claim maps or verdicts are dropped.

## Human checkpoints

| Gate | Approve | Revise (with feedback) | Reject |
|---|---|---|---|
| plan | start research | re-plan with the feedback | stop the run |
| evidence | go on to analysis | run the feedback as a follow-up research task, then re-verify | stop the run |
| decision | final status `approved` | re-decide with the feedback | final status `rejected` (still curated) |

### Web review UI

```bash
research-agents run --web "Should we migrate our warehouse to Snowflake?"
# Review checkpoints at: http://127.0.0.1:8765/?token=...
```

`--web` starts a local review page and opens it in your browser. Each checkpoint shows structured data:
- **plan**: the task graph with its dependencies
- **evidence**: claims with their status, adjudicated conflicts, and a searchable evidence list (disputed items are struck through)
- **decision**: the recommendation with clickable `E#` citations that open the quote and source

A side panel shows a live agent-activity feed and a history of review decisions. Revise and reject take written feedback, and your reviewer name is recorded in the audit log. When the run ends, the page shows the report and a download button, and the server stays up until you press Ctrl-C.

The page uses only the standard library and keeps its defenses in place: it binds to `127.0.0.1`, every API call needs the random token in the URL, and it is served with a nonce-based CSP. Web-sourced text is always rendered as text, never as HTML. Use `--host`/`--port` to change the address (the CLI warns if you bind beyond localhost) and `--no-browser` to stop it opening automatically. To embed it in your own code, use `WebGate`, which is both the gate and a run observer: `Orchestrator(settings, gate, observers=[gate])`.

Every gate decision is written to `runs/<id>/checkpoints.jsonl`. When a reviewer rejects with a reason, that reason is saved as a lesson. To use your own review channel (Slack, a web UI, a ticketing system), implement `HumanGate.review(stage, summary) -> GateDecision`.

## Long-term memory

`memory.db` stores four kinds of record:
- **facts**: only claims that were corroborated or that won adjudication, together with their source URLs
- **decisions**: with their approval status
- **lessons**: reliable and unreliable sources, pitfalls, and reviewer preferences
- **runs**: one row per run

At the start of each run, the Planner gets a briefing of relevant records. Researchers can also query memory directly. Memory steers research but never counts as evidence: anything time-sensitive is checked again against fresh sources.

## Usage

```bash
uv venv && uv pip install -e '.[dev]'
export ANTHROPIC_API_KEY=...          # or `ant auth login`

research-agents run "Should we migrate our analytics warehouse from Redshift to Snowflake in 2027?"
research-agents run --web "..."            # review checkpoints in the browser
research-agents run --auto-approve "..."   # unattended; gates are still audited
research-agents memory search "snowflake pricing"
research-agents memory runs
research-agents memory forget 42
```

Or from Python:

```python
from research_agents import Orchestrator, Settings
from research_agents.checkpoints import CLIGate

result = Orchestrator(Settings(max_parallel_researchers=6), CLIGate()).run("...")
print(result.decision.recommendation, result.report_path)
```

Each run writes `runs/<id>/` containing `plan.json`, `findings.json`, `evidence.json`, `verification.json`, `analysis.json`, `decision.json`, `report.md`, `events.jsonl`, `checkpoints.jsonl` and `usage.json`.

## Model and API settings

- `claude-opus-5-5` with adaptive thinking. Effort is set explicitly per role (the model's default is `medium`). Change it in `Settings.effort`.
- Every request streams, so long agent turns don't hit HTTP timeouts. History is append-only, which preserved thinking requires.
- Tool-free agents return JSON through `output_config.format`. Agents that use tools return a strict `submit_result` tool call instead, because web-search citations can't be combined with a JSON output format.
- `fallbacks: "default"` (beta `server-side-fallback-2026-07-01`) re-runs a request on another model if the first model declines it. This works on the Claude API only; pass `--no-fallbacks` on Bedrock, Vertex or Foundry. A researcher that still fails or gets declined is recorded as `RESEARCH FAILED` and the rest of the run continues.
- Prompt caching applies to each role's system prompt and to the conversation tail.

## Tests

```bash
pytest -q
```

The suite runs the whole pipeline offline against a scripted fake client (`tests/fake_client.py`). It covers re-planning after a revise, dependency hand-off between tasks, both evidence guardrails, conflict adjudication, the decision repair loop, memory carrying over between runs, rejection, researcher failure, `pause_turn` resumption, and refusals.
