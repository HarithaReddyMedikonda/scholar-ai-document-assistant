import type { Source } from "../api/client";
import Icon from "./Icon";

export default function SourceList({ sources }: { sources: Source[] }) {
  if (!sources.length) return null;
  return (
    <section className="sources" aria-label="Answer sources">
      <div className="sources-heading">
        <span className="sources-rule" />
        <span>GROUNDED IN YOUR PAPER</span>
        <span className="sources-rule" />
      </div>
      <div className="source-list">
        {sources.map((source, index) => (
          <article className="source-card" key={`${source.page}-${index}`}>
            <div className="source-meta">
              <span className="page-badge"><Icon name="file" size={13} />Page {source.page}</span>
              <span className="relevance" title="Similarity score">
                {Math.round(source.relevance_score * 100)}% match
              </span>
            </div>
            <blockquote>{source.excerpt}</blockquote>
          </article>
        ))}
      </div>
    </section>
  );
}
