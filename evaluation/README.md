# Evaluation workflow

`questions.json` provides three starter questions with evidence descriptions. Expected page numbers are paper-specific, so they are intentionally blank rather than fabricated.

1. Choose a research-paper PDF and inspect it manually.
2. In `questions.json`, add the page number(s) that actually contain the evidence to each `expected_pages` list.
3. Start the API and configure `OPENAI_API_KEY` in `.env`.
4. From the project root, run:

   ```bash
   python -m evaluation.run_evaluation --pdf /absolute/path/to/paper.pdf
   ```

The script uploads the PDF, asks each question, and reports whether an expected page was among the returned sources, plus whether answer page citations match those sources. This is a basic retrieval check and citation-consistency check, not proof that the answer is entailed by its citations. Review answers against the cited excerpts and record the selected paper and results when comparing changes. The script makes embedding and answer-generation API calls.
