.PHONY: install run test lint format

install:
	pip install -e .[dev]

run:
	uvicorn startup_builder_agent.main:app --reload --host 0.0.0.0 --port 8000

test:
	pytest -q

lint:
	ruff check src tests

format:
	ruff format src tests
