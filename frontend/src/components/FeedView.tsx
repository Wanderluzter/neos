import type { NewsFilters } from "../api";
import type { FilterOptions, NewsItem } from "../types";
import { FilterBar } from "./FilterBar";
import { NewsCard } from "./NewsCard";

export function FeedView({
  items,
  loading,
  filterOptions,
  filters,
  onChangeFilters,
}: {
  items: NewsItem[];
  loading: boolean;
  filterOptions: FilterOptions | null;
  filters: NewsFilters;
  onChangeFilters: (next: NewsFilters) => void;
}) {
  return (
    <>
      <FilterBar options={filterOptions} value={filters} onChange={onChangeFilters} />

      <main className="feed">
        {loading && <p className="feed__empty">Carregando…</p>}
        {!loading && items.length === 0 && (
          <div className="feed__empty">
            <p>Nenhuma notícia por aqui ainda.</p>
            <p className="feed__empty-hint">
              Clique em <strong>Atualizar notícias</strong> para coletar e apurar as notícias do dia.
            </p>
          </div>
        )}
        {items.map((item) => (
          <NewsCard key={item.id} item={item} />
        ))}
      </main>
    </>
  );
}
