import type { NewsItem } from "../types";
import { VerificationStamp } from "./VerificationStamp";

function formatDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function NewsCard({ item }: { item: NewsItem }) {
  return (
    <article className="card">
      <div className="card__stamp-slot">
        <VerificationStamp status={item.status} label={item.ai_verification_label} confidence={item.ai_confidence} />
      </div>

      <div className="card__meta">
        <span className="card__source">{item.source}</span>
        {item.author && <span className="card__author">{item.author}</span>}
        <span className="card__date">{formatDate(item.published_at ?? item.collected_at)}</span>
      </div>

      <h2 className="card__title">
        <a href={item.link} target="_blank" rel="noreferrer">
          {item.title}
        </a>
      </h2>

      {item.ai_summary && <p className="card__summary">{item.ai_summary}</p>}

      {(item.ai_category || item.ai_sentiment || item.ai_intention) && (
        <div className="card__tags">
          {item.ai_category && <span className="tag">{item.ai_category}</span>}
          {item.ai_sentiment && <span className={`tag tag--sentiment-${item.ai_sentiment}`}>{item.ai_sentiment}</span>}
          {item.ai_intention && <span className="tag">{item.ai_intention}</span>}
        </div>
      )}

      {item.ai_notes && (
        <details className="card__notes">
          <summary>Nota de apuração</summary>
          <p>{item.ai_notes}</p>
        </details>
      )}
    </article>
  );
}
