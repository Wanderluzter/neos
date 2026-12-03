import { useCallback, useEffect, useState } from "react";
import { fetchFilterOptions, fetchNews, fetchStats, fetchWatches, runPipeline } from "./api";
import type { NewsFilters } from "./api";
import { AlertsView } from "./components/AlertsView";
import { CalendarView } from "./components/CalendarView";
import { DashboardView } from "./components/DashboardView";
import { FeedView } from "./components/FeedView";
import { SourcesView } from "./components/SourcesView";
import type { FilterOptions, NewsItem, StatsResponse } from "./types";
import "./app.css";

type Tab = "feed" | "dashboard" | "calendar" | "sources" | "alerts";

function App() {
  const [tab, setTab] = useState<Tab>("feed");
  const [items, setItems] = useState<NewsItem[]>([]);
  const [filters, setFilters] = useState<NewsFilters>({});
  const [filterOptions, setFilterOptions] = useState<FilterOptions | null>(null);
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastRun, setLastRun] = useState<string | null>(null);
  const [unreadAlerts, setUnreadAlerts] = useState(0);

  const load = useCallback(async (activeFilters: NewsFilters) => {
    setLoading(true);
    setError(null);
    try {
      const [news, options, statsResp] = await Promise.all([
        fetchNews(activeFilters),
        fetchFilterOptions(),
        fetchStats(),
      ]);
      setItems(news);
      setFilterOptions(options);
      setStats(statsResp);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao carregar notícias.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadUnreadAlerts = useCallback(async () => {
    try {
      const watches = await fetchWatches();
      setUnreadAlerts(watches.reduce((sum, w) => sum + w.unread_count, 0));
    } catch {
      // não bloqueia o resto da tela por causa do badge
    }
  }, []);

  useEffect(() => {
    load(filters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  useEffect(() => {
    loadUnreadAlerts();
  }, [loadUnreadAlerts]);

  // Ao sair da aba Alertas, os hits vistos já foram marcados como lidos no
  // backend — refaz a contagem pra tirar o badge do que acabou de ser aberto.
  useEffect(() => {
    if (tab !== "alerts") loadUnreadAlerts();
  }, [tab, loadUnreadAlerts]);

  async function handleRun() {
    setRunning(true);
    setError(null);
    try {
      const result = await runPipeline();
      const alertNote = result.new_alerts > 0 ? ` · ${result.new_alerts} novo(s) alerta(s)` : "";
      setLastRun(
        `Coletadas ${Object.values(result.collected).reduce((a, b) => a + b, 0)} · classificadas ${result.processed}${alertNote}`
      );
      await load(filters);
      await loadUnreadAlerts();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao rodar a apuração.");
    } finally {
      setRunning(false);
    }
  }

  const dateLabel = new Date().toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
  });

  return (
    <div className="page">
      <header className="masthead">
        <div className="masthead__row">
          <div>
            <p className="masthead__eyebrow">Edição de {dateLabel}</p>
            <h1 className="masthead__title">NewsVerify</h1>
            <p className="masthead__subtitle">
              Coleta, classificação e triagem de verificação — atualizado sob demanda.
            </p>
          </div>
          <button className="btn btn--primary" onClick={handleRun} disabled={running}>
            {running ? "Apurando…" : "Atualizar notícias"}
          </button>
        </div>
        {lastRun && <p className="masthead__runinfo">{lastRun}</p>}
        {error && <p className="masthead__error">{error}</p>}
      </header>

      <nav className="tabs" aria-label="Seções">
        <button className={`tab ${tab === "feed" ? "tab--active" : ""}`} onClick={() => setTab("feed")}>
          Feed
        </button>
        <button className={`tab ${tab === "dashboard" ? "tab--active" : ""}`} onClick={() => setTab("dashboard")}>
          Dashboard
        </button>
        <button className={`tab ${tab === "calendar" ? "tab--active" : ""}`} onClick={() => setTab("calendar")}>
          Calendário
        </button>
        <button className={`tab ${tab === "sources" ? "tab--active" : ""}`} onClick={() => setTab("sources")}>
          Fontes
        </button>
        <button className={`tab ${tab === "alerts" ? "tab--active" : ""}`} onClick={() => setTab("alerts")}>
          Alertas
          {unreadAlerts > 0 && <span className="tab__badge">{unreadAlerts}</span>}
        </button>
      </nav>

      {tab === "feed" && (
        <FeedView
          items={items}
          loading={loading}
          filterOptions={filterOptions}
          filters={filters}
          onChangeFilters={setFilters}
        />
      )}
      {tab === "dashboard" && (
        <DashboardView
          stats={stats}
          items={items}
          loading={loading}
          filterOptions={filterOptions}
          filters={filters}
          onChangeFilters={setFilters}
        />
      )}
      {tab === "calendar" && <CalendarView />}
      {tab === "sources" && <SourcesView />}
      {tab === "alerts" && <AlertsView />}
    </div>
  );
}

export default App;
