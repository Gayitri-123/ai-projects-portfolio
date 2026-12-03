# Startup Builder AI Agent

Agentic AI project that generates a startup execution playbook from a startup idea and business constraints.

## What It Does

- Validates a startup idea
- Produces market and competitor insights
- Builds an MVP roadmap
- Suggests a go-to-market strategy
- Recommends a funding path

## Architecture

- FastAPI app for API interface
- LangGraph-based orchestrator for multi-step planning
- Pydantic schemas for strict structured outputs
- Tool layer with pluggable research/analysis functions

## Quick Start

### 1) Create environment and install dependencies

```bash
python -m venv .venv
source .venv/bin/activate
pip install -e .[dev]
```

### 2) Configure environment

```bash
cp .env.example .env
```

### 3) Run the API

```bash
make run
```

API docs: http://localhost:8000/docs

## Example Request

```bash
curl -X POST http://localhost:8000/api/v1/plan \
  -H "Content-Type: application/json" \
  -d '{
    "startup_idea": "An AI tool that helps founders test startup ideas and build MVP plans",
    "target_market": "Early-stage founders",
    "budget_usd": 15000,
    "timeline_months": 6
  }'
```

## Tests

```bash
make test
```

## Docker

```bash
docker compose up --build
```

## Next Iterations

- Replace mock tools with live web search and data APIs
- Add memory and task delegation across specialist agents
- Add evaluation and feedback loop for plan quality
