from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

import httpx


def citation_pages(answer: str) -> set[int]:
    return {int(page) for page in re.findall(r"\[Page\s+(\d+)\]", answer)}


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Measure expected-page retrieval and answer citation consistency."
    )
    parser.add_argument("--pdf", type=Path, required=True, help="Research-paper PDF.")
    parser.add_argument(
        "--questions",
        type=Path,
        default=Path(__file__).with_name("questions.json"),
        help="JSON file with questions and manually checked expected_pages.",
    )
    parser.add_argument(
        "--api-url", default="http://127.0.0.1:8000/api", help="Backend API base URL."
    )
    args = parser.parse_args()

    cases: dict[str, Any] = json.loads(args.questions.read_text(encoding="utf-8"))
    questions = cases.get("questions", [])
    if not questions or any(not item.get("expected_pages") for item in questions):
        parser.error(
            "Set a non-empty expected_pages list for every question after checking "
            "the selected PDF."
        )
    if not args.pdf.is_file():
        parser.error(f"PDF not found: {args.pdf}")

    results: list[dict[str, Any]] = []
    try:
        with httpx.Client(timeout=120) as client:
            with args.pdf.open("rb") as pdf_file:
                upload = client.post(
                    f"{args.api_url.rstrip('/')}/documents",
                    files={"file": (args.pdf.name, pdf_file, "application/pdf")},
                )
            upload.raise_for_status()
            document_id = upload.json()["document_id"]

            for case in questions:
                response = client.post(
                    f"{args.api_url.rstrip('/')}/documents/{document_id}/questions",
                    json={"question": case["question"]},
                )
                response.raise_for_status()
                answer = response.json()
                retrieved_pages = {source["page"] for source in answer["sources"]}
                expected_pages = set(case["expected_pages"])
                cited = citation_pages(answer["answer"])
                results.append(
                    {
                        "id": case["id"],
                        "retrieval_hit": bool(retrieved_pages & expected_pages),
                        "retrieved_pages": sorted(retrieved_pages),
                        "expected_pages": sorted(expected_pages),
                        "citations_within_retrieved_sources": bool(cited)
                        and cited.issubset(retrieved_pages),
                        "cited_pages": sorted(cited),
                        "insufficient_evidence": answer["insufficient_evidence"],
                    }
                )
    except httpx.HTTPError as error:
        print(f"Evaluation request failed: {error}", file=sys.stderr)
        return 1

    retrieval_rate = sum(item["retrieval_hit"] for item in results) / len(results)
    citation_rate = sum(
        item["citations_within_retrieved_sources"] for item in results
    ) / len(results)
    print(
        json.dumps(
            {
                "question_count": len(results),
                "retrieval_hit_rate_at_configured_k": retrieval_rate,
                "citation_consistency_rate": citation_rate,
                "results": results,
                "note": (
                    "Citation consistency checks page references against returned "
                    "sources; it does not prove semantic entailment. Manually review "
                    "answers for factual grounding."
                ),
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
