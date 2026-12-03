"""Typed contracts passed between agents. These are also the structured-output schemas."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

SourceType = Literal[
    "primary", "government", "peer_reviewed", "industry_report", "news", "blog", "memory", "other"
]
Confidence = Literal["low", "medium", "high"]


# ---------- Planning ----------

class ResearchTask(BaseModel):
    id: str = Field(description="Short id such as T1, T2")
    question: str = Field(description="A specific, answerable research question")
    rationale: str = Field(description="Why answering this matters for the objective")
    depends_on: list[str] = Field(description="Ids of tasks whose findings this task needs first")
    suggested_queries: list[str] = Field(description="Starting search queries")


class Plan(BaseModel):
    objective_restated: str
    decision_to_make: str = Field(description="The concrete decision the final output must support")
    success_criteria: list[str]
    tasks: list[ResearchTask]
    analysis_approach: str = Field(description="How findings will be combined into a decision")


# ---------- Evidence ----------

class Evidence(BaseModel):
    id: str
    task_id: str
    claim: str
    quote: str
    source_url: str
    source_title: str
    source_type: SourceType
    published: str | None = None
    confidence: Confidence
    recorded_by: str


# ---------- Verification ----------

class ClaimAssessment(BaseModel):
    claim: str = Field(description="A normalized claim that one or more evidence items assert")
    supporting_evidence: list[str]
    contradicting_evidence: list[str]
    status: Literal["corroborated", "single_source", "conflicted", "refuted"]
    notes: str


class ClaimMap(BaseModel):
    claims: list[ClaimAssessment]


class ConflictVerdict(BaseModel):
    claim: str
    verdict: Literal["supported", "refuted", "partially_supported", "unresolved"]
    resolved_statement: str = Field(description="The most accurate statement given all evidence")
    reasoning: str = Field(description="Why the winning sources are more credible, or why it is unresolved")
    evidence_ids: list[str] = Field(description="All evidence ids relied on, including new ones recorded")
    confidence: Confidence


class VerificationReport(BaseModel):
    claims: list[ClaimAssessment]
    verdicts: list[ConflictVerdict]


# ---------- Analysis ----------

class Insight(BaseModel):
    statement: str
    evidence_ids: list[str]
    confidence: Confidence


class Analysis(BaseModel):
    summary: str
    insights: list[Insight]
    quantitative_results: list[str] = Field(description="Computed figures with how they were derived")
    gaps: list[str] = Field(description="Important unknowns that limit the decision")


# ---------- Decision ----------

class Option(BaseModel):
    name: str
    description: str
    pros: list[Insight]
    cons: list[Insight]


class Decision(BaseModel):
    decision_question: str
    recommendation: str
    rationale: list[Insight] = Field(description="Every reason must cite evidence ids")
    options_considered: list[Option]
    risks: list[Insight]
    assumptions: list[str]
    open_questions: list[str]
    overall_confidence: Confidence


# ---------- Memory curation ----------

class Lesson(BaseModel):
    topic: str
    lesson: str


class CuratedMemory(BaseModel):
    lessons: list[Lesson] = Field(
        description="Reusable lessons: reliable/unreliable sources, pitfalls, reviewer preferences"
    )
