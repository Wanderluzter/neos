import type { NewsItem } from "../types";
import { VerificationStamp } from "./VerificationStamp";

export type CardVariant = "lead" | "side" | "brief";

function formatDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function NewsCard({
  item,
  variant = "brief",
  delay = 0,
}: {
  item: NewsItem;
  variant?: CardVariant;
  /** atraso da animação de entrada, em ms, para as matérias surgirem em sequência */
  delay?: number;
}) {
  const TitleTag = variant === "lead" ? "h2" : "h3";

  return (
    <article className={`card card--${variant}`} style={{ animationDelay: `${delay}ms` }}>
      <div className="card__stamp-slot">
        <VerificationStamp status={item.status} label={item.ai_verification_label} confidence={item.ai_confidence} />
      </div>

      {item.ai_category && <p className="card__kicker">{item.ai_category}</p>}

      <TitleTag className="card__title">
        <a href={item.link} target="_blank" rel="noreferrer">
          {item.title}
        </a>
      </TitleTag>

      <div className="card__meta">
        <span className="card__source">{item.source}</span>
        {item.author && <span className="card__author">{item.author}</span>}
        <span className="card__date">{formatDate(item.published_at ?? item.collected_at)}</span>
      </div>

      {item.ai_summary && <p className="card__summary">{item.ai_summary}</p>}

      {(item.ai_sentiment || item.ai_intention) && (
        <div className="card__tags">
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
