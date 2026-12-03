"""Client-side tools shared by the research and verification agents."""

from __future__ import annotations

from pydantic import BaseModel, Field

from .ledger import EvidenceLedger
from .llm import AgentContext, ClientTool, normalize_text, normalize_url
from .memory import LongTermMemory
from .schemas import Confidence, SourceType


class RecordEvidenceInput(BaseModel):
    claim: str = Field(description="One atomic factual claim, stated precisely (numbers, dates, scope)")
    quote: str = Field(description="Verbatim excerpt from the source that supports the claim")
    source_url: str = Field(description="URL of the page the quote came from - must be a page you searched or fetched")
    source_title: str
    source_type: SourceType
    published: str | None = Field(description="Publication date if known (YYYY-MM-DD or YYYY), else null")
    confidence: Confidence = Field(description="How reliable this source is for this specific claim")


class SearchMemoryInput(BaseModel):
    query: str = Field(description="Keywords to search long-term memory for")
    limit: int = Field(description="Max results, 1-10")


def record_evidence_tool(ledger: EvidenceLedger) -> ClientTool:
    def handle(args: RecordEvidenceInput, ctx: AgentContext) -> str:
        # Guardrail 1: the URL must have come back from a web_search / web_fetch in this session.
        if not ctx.saw(args.source_url):
            return (
                "REJECTED: that URL was not returned by any web_search or web_fetch call in this session. "
                "Only record evidence from sources you actually retrieved."
            )
        # Guardrail 2: if we fetched the page as text, the quote must appear in it.
        page = ctx.fetched_text.get(normalize_url(args.source_url))
        if page is not None and normalize_text(args.quote) not in page:
            return (
                "REJECTED: the quote does not appear verbatim in the fetched page. "
                "Copy the exact text from the source."
            )
        item, created = ledger.add(task_id=ctx.task_id, recorded_by=ctx.agent, **args.model_dump())
        return f"Recorded as {item.id}." if created else f"Already recorded as {item.id}."

    return ClientTool(
        name="record_evidence",
        description=(
            "Record one piece of evidence in the shared evidence ledger. Call once per distinct claim. "
            "Record contradicting evidence too - do not filter for a preferred answer. Returns the "
            "evidence id (e.g. E7) that later analysis will cite."
        ),
        input_model=RecordEvidenceInput,
        handler=handle,
    )


def search_memory_tool(memory: LongTermMemory) -> ClientTool:
    def handle(args: SearchMemoryInput, ctx: AgentContext) -> str:
        hits = memory.search(args.query, limit=max(1, min(args.limit, 10)))
        if not hits:
            return "No matching memories."
        return "\n".join(h.render() for h in hits)

    return ClientTool(
        name="search_memory",
        description=(
            "Search long-term memory from previous runs: verified facts, past decisions, and lessons "
            "about source reliability. Memory can be stale - use it to direct research, then confirm "
            "time-sensitive facts with fresh sources before recording them as evidence."
        ),
        input_model=SearchMemoryInput,
        handler=handle,
    )
