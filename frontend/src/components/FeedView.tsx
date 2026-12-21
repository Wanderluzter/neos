import type { NewsFilters } from "../api";
import type { FilterOptions, NewsItem } from "../types";
import { FilterBar } from "./FilterBar";
import { NewsCard } from "./NewsCard";
import { SectionHead } from "./SectionHead";

function Skeleton() {
  return (
    <div className="skeleton" aria-hidden="true">
      <div className="skeleton__block">
        <span className="skeleton__line skeleton__line--short" />
        <span className="skeleton__line skeleton__line--title" />
        <span className="skeleton__line skeleton__line--title skeleton__line--short" />
        <span className="skeleton__line" />
        <span className="skeleton__line" />
        <span className="skeleton__line skeleton__line--short" />
      </div>
      <div className="skeleton__block">
        <span className="skeleton__line skeleton__line--short" />
        <span className="skeleton__line" />
        <span className="skeleton__line" />
        <span className="skeleton__line skeleton__line--short" />
        <span className="skeleton__line" />
        <span className="skeleton__line skeleton__line--short" />
      </div>
    </div>
  );
}

/** Primeira página: a matéria mais recente vira manchete, as duas seguintes
 * ficam na coluna ao lado e o resto entra em colunas de jornal. */
export function FeedView({
  items,
  loading,
  filterOptions,
  filters,
  onChangeFilters,
  onRun,
  running,
}: {
  items: NewsItem[];
  loading: boolean;
  filterOptions: FilterOptions | null;
  filters: NewsFilters;
  onChangeFilters: (next: NewsFilters) => void;
  onRun: () => void;
  running: boolean;
}) {
  const [lead, ...rest] = items;
  const side = rest.slice(0, 2);
  const briefs = rest.slice(2);
  const showSkeleton = loading && items.length === 0;

  return (
    <>
      <SectionHead title="Primeira página" note={items.length > 0 ? `${items.length} matérias` : undefined} />
      <FilterBar options={filterOptions} value={filters} onChange={onChangeFilters} />

      <main className="feed" aria-busy={loading}>
        {showSkeleton && <Skeleton />}
        {!loading && items.length === 0 && (
          <div className="feed__empty">
            <p>Nenhuma notícia nesta edição ainda.</p>
            <p className="feed__empty-hint">
              {Object.values(filters).some(Boolean)
                ? "Nenhuma matéria bate com esses filtros."
                : "Atualize as notícias para coletar e apurar as matérias do dia."}
            </p>
            {!Object.values(filters).some(Boolean) && (
              <p>
                <button className="btn btn--primary" onClick={onRun} disabled={running}>
                  {running ? "Apurando…" : "Atualizar notícias"}
                </button>
              </p>
            )}
          </div>
        )}

        {lead && (
          <div className="feed__lead">
            <NewsCard item={lead} variant="lead" />
          </div>
        )}
        {side.length > 0 && (
          <div className="feed__side">
            {side.map((item, i) => (
              <NewsCard key={item.id} item={item} variant="side" delay={80 * (i + 1)} />
            ))}
          </div>
        )}
        {briefs.length > 0 && (
          <div className="feed__columns">
            {briefs.map((item, i) => (
              <NewsCard key={item.id} item={item} variant="brief" delay={Math.min(40 * i, 600)} />
            ))}
          </div>
        )}
      </main>
    </>
  );
}
