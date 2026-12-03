import type { NewsFilters } from "../api";
import type { FilterKey, FilterOptions, NewsItem, StatsResponse } from "../types";
import { FILTER_LABELS } from "../types";
import { BarChart } from "./BarChart";
import { FilterBar } from "./FilterBar";

const CHART_DIMENSIONS: { key: FilterKey; title: string }[] = [
  { key: "category", title: "Por assunto" },
  { key: "sentiment", title: "Por sentimento" },
  { key: "intention", title: "Por intenção" },
  { key: "verification_label", title: "Por verificação" },
  { key: "source", title: "Por fonte" },
  { key: "author", title: "Por jornalista" },
];

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function DashboardView({
  stats,
  items,
  loading,
  filterOptions,
  filters,
  onChangeFilters,
}: {
  stats: StatsResponse | null;
  items: NewsItem[];
  loading: boolean;
  filterOptions: FilterOptions | null;
  filters: NewsFilters;
  onChangeFilters: (next: NewsFilters) => void;
}) {
  function toggleFilter(key: FilterKey, value: string) {
    onChangeFilters({ ...filters, [key]: filters[key] === value ? undefined : value });
  }

  return (
    <div className="dashboard">
      <FilterBar options={filterOptions} value={filters} onChange={onChangeFilters} />

      {stats && (
        <p className="dashboard__total">
          <strong>{stats.total}</strong> notícias no total · clique numa barra para filtrar por ela
        </p>
      )}

      <div className="dashboard__charts">
        {CHART_DIMENSIONS.map(({ key, title }) => (
          <BarChart
            key={key}
            title={title}
            data={stats?.[key] ?? {}}
            activeKey={filters[key]}
            onBarClick={(value) => toggleFilter(key, value)}
          />
        ))}
      </div>

      <section className="analysis-table">
        <h3 className="analysis-table__title">
          Notícias no estado atual {loading && <span className="analysis-table__loading">carregando…</span>}
        </h3>
        {!loading && items.length === 0 && <p className="feed__empty">Nenhuma notícia bate com esses filtros.</p>}
        {items.length > 0 && (
          <div className="analysis-table__scroll">
            <table>
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Fonte</th>
                  <th>Jornalista</th>
                  <th>Título</th>
                  <th>{FILTER_LABELS.category}</th>
                  <th>{FILTER_LABELS.sentiment}</th>
                  <th>{FILTER_LABELS.intention}</th>
                  <th>{FILTER_LABELS.verification_label}</th>
                  <th>Confiança</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>{formatDate(item.published_at ?? item.collected_at)}</td>
                    <td>{item.source}</td>
                    <td>{item.author ?? "—"}</td>
                    <td className="analysis-table__title-cell">
                      <a href={item.link} target="_blank" rel="noreferrer">
                        {item.title}
                      </a>
                    </td>
                    <td>{item.ai_category ?? "—"}</td>
                    <td>{item.ai_sentiment ?? "—"}</td>
                    <td>{item.ai_intention ?? "—"}</td>
                    <td>{item.ai_verification_label ?? item.status}</td>
                    <td>{item.ai_confidence != null ? `${Math.round(item.ai_confidence * 100)}%` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
