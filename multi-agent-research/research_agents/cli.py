"""Command-line entry point.

    research-agents run "Should we migrate our analytics warehouse to DuckDB?"
    research-agents run --auto-approve "..."      # unattended; gates still audited
    research-agents run --web "..."               # review checkpoints in the browser
    research-agents memory search "duckdb"
    research-agents memory runs
"""

from __future__ import annotations

import argparse
import sys
import time
import webbrowser
from pathlib import Path

from .checkpoints import AutoApproveGate, CLIGate
from .config import Settings
from .memory import LongTermMemory
from .orchestrator import Orchestrator


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="research-agents", description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--memory", type=Path, default=Path("memory.db"), help="long-term memory database")
    sub = parser.add_subparsers(dest="command", required=True)

    run = sub.add_parser("run", help="research an objective and produce a decision")
    run.add_argument("objective", help="the objective or decision to research (or - to read stdin)")
    review = run.add_mutually_exclusive_group()
    review.add_argument("--auto-approve", action="store_true", help="skip interactive checkpoints")
    review.add_argument("--web", action="store_true", help="review checkpoints in a browser UI")
    run.add_argument("--host", default="127.0.0.1", help="web UI bind address (default: localhost only)")
    run.add_argument("--port", type=int, default=8765, help="web UI port")
    run.add_argument("--no-browser", action="store_true", help="don't open the web UI automatically")
    run.add_argument("--model", default=Settings.model)
    run.add_argument("--parallel", type=int, default=Settings.max_parallel_researchers)
    run.add_argument("--runs-dir", type=Path, default=Path("runs"))
    run.add_argument("--no-fallbacks", action="store_true",
                     help="disable server-side refusal fallbacks (required on Bedrock/Vertex/Foundry)")

    mem = sub.add_parser("memory", help="inspect long-term memory")
    mem_sub = mem.add_subparsers(dest="memory_command", required=True)
    search = mem_sub.add_parser("search")
    search.add_argument("query")
    search.add_argument("--limit", type=int, default=10)
    mem_sub.add_parser("runs")
    forget = mem_sub.add_parser("forget")
    forget.add_argument("id", type=int)

    args = parser.parse_args(argv)

    if args.command == "memory":
        memory = LongTermMemory(args.memory)
        if args.memory_command == "search":
            hits = memory.search(args.query, limit=args.limit)
            print("\n".join(h.render() for h in hits) or "No matches.")
        elif args.memory_command == "runs":
            for r in memory.runs():
                print(f"{r['id']}  {r['status']:<28} {r['objective'][:80]}")
        elif args.memory_command == "forget":
            print("Deleted." if memory.forget(args.id) else "No such memory.")
        return 0

    objective = sys.stdin.read().strip() if args.objective == "-" else args.objective
    settings = Settings(model=args.model, max_parallel_researchers=args.parallel, memory_path=args.memory,
                        runs_dir=args.runs_dir, use_server_fallbacks=not args.no_fallbacks)
    if args.web:
        return _run_web(args, settings, objective)
    gate = AutoApproveGate() if args.auto_approve else CLIGate()
    result = Orchestrator(settings, gate).run(objective)
    return _summarize(result)


def _summarize(result) -> int:
    print(f"\nRun {result.run_id}: {result.status}")
    if result.decision:
        print(f"Recommendation: {result.decision.recommendation}")
    if result.report_path:
        print(f"Report: {result.report_path}")
    print(f"Artifacts: {result.run_dir}")
    return 0 if result.status == "approved" else 1


def _run_web(args: argparse.Namespace, settings: Settings, objective: str) -> int:
    from .web import WebGate

    if args.host not in ("127.0.0.1", "localhost", "::1"):
        print(f"Warning: binding to {args.host} exposes the review UI beyond this machine. "
              "Anyone with the URL (it contains the token) can approve checkpoints.", file=sys.stderr)
    gate = WebGate(args.host, args.port)
    print(f"Review checkpoints at: {gate.url}\n", flush=True)
    if not args.no_browser:
        webbrowser.open(gate.url)
    code = 1
    try:
        try:
            code = _summarize(Orchestrator(settings, gate, observers=[gate]).run(objective))
        except Exception as e:  # the UI already shows the failure; keep it up for inspection
            print(f"\nRun failed: {type(e).__name__}: {e}", file=sys.stderr)
        print("\nThe review UI stays open so you can read the result. Press Ctrl-C to exit.", flush=True)
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        pass
    finally:
        gate.close()
    return code


if __name__ == "__main__":
    sys.exit(main())
