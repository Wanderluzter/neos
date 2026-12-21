import { useCallback, useEffect, useState } from "react";
import { fetchFilterOptions, fetchNews, fetchStats, fetchWatches, runPipeline } from "./api";
import type { NewsFilters } from "./api";
import { AlertsView } from "./components/AlertsView";
import { CalendarView } from "./components/CalendarView";
import { DashboardView } from "./components/DashboardView";
import { FeedView } from "./components/FeedView";
import { SectionHead } from "./components/SectionHead";
import { SourcesView } from "./components/SourcesView";
import { Ticker } from "./components/Ticker";
import type { FilterOptions, NewsItem, StatsResponse } from "./types";
import { useTheme } from "./useTheme";
import "./app.css";

type Tab = "feed" | "dashboard" | "calendar" | "sources" | "alerts";

const TABS: { id: Tab; label: string }[] = [
  { id: "feed", label: "Primeira página" },
  { id: "dashboard", label: "Análise" },
  { id: "calendar", label: "Calendário" },
  { id: "sources", label: "Fontes" },
  { id: "alerts", label: "Alertas" },
];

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
  const { theme, toggle: toggleTheme } = useTheme();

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
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const filtersActive = Object.values(filters).some(Boolean);

  return (
    <div className="page">
      <div className="folio">
        <div className="folio__group">
          <span>{dateLabel}</span>
          <span className="folio__sep" aria-hidden="true" />
          <span>Edição digital</span>
        </div>
        <div className="folio__group">
          {stats && <span>{stats.total} matérias no arquivo</span>}
          <button
            className="theme-toggle"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Mudar para o modo claro" : "Mudar para o modo escuro"}
          >
            {theme === "dark" ? "☀ Claro" : "☾ Escuro"}
          </button>
        </div>
      </div>

      <header className="masthead">
        <p className="masthead__eyebrow">Coleta · Classificação · Triagem</p>
        <h1 className="masthead__title">NewsVerify</h1>
        <p className="masthead__subtitle">
          As notícias do dia, lidas por um LLM: resumo, assunto, tom e um carimbo dizendo se a matéria traz
          elementos que dá para checar.
        </p>
        <div className="masthead__bar">
          <div className="masthead__status" role="status" aria-live="polite">
            {running && (
              <span>
                <span className="press-dot" aria-hidden="true" />
                Rodando a apuração: coletando os feeds e classificando cada matéria…
              </span>
            )}
            {!running && error && <p className="masthead__error">{error}</p>}
            {!running && !error && lastRun && <p className="masthead__runinfo">{lastRun}</p>}
            {!running && !error && !lastRun && <span>Atualizado sob demanda.</span>}
          </div>
          <button className="btn btn--primary" onClick={handleRun} disabled={running}>
            {running ? "Apurando…" : "Atualizar notícias"}
          </button>
        </div>
      </header>

      {!filtersActive && <Ticker items={items} />}

      <nav className="tabs" aria-label="Seções">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            className={`tab ${tab === id ? "tab--active" : ""}`}
            onClick={() => setTab(id)}
            aria-current={tab === id ? "page" : undefined}
          >
            {label}
            {id === "alerts" && unreadAlerts > 0 && (
              <span className="tab__badge" aria-label={`${unreadAlerts} novas`}>
                {unreadAlerts}
              </span>
            )}
          </button>
        ))}
      </nav>

      <div key={tab} className="ink-in">
        {tab === "feed" && (
          <FeedView
            items={items}
            loading={loading}
            filterOptions={filterOptions}
            filters={filters}
            onChangeFilters={setFilters}
            onRun={handleRun}
            running={running}
          />
        )}
        {tab === "dashboard" && (
          <>
            <SectionHead title="Análise" note="clique numa barra para filtrar" />
            <DashboardView
              stats={stats}
              items={items}
              loading={loading}
              filterOptions={filterOptions}
              filters={filters}
              onChangeFilters={setFilters}
            />
          </>
        )}
        {tab === "calendar" && (
          <>
            <SectionHead title="Calendário" note="escolha um dia para ver o resumo" />
            <CalendarView />
          </>
        )}
        {tab === "sources" && (
          <>
            <SectionHead title="Fontes" />
            <SourcesView />
          </>
        )}
        {tab === "alerts" && (
          <>
            <SectionHead title="Alertas" />
            <AlertsView />
          </>
        )}
      </div>

      <footer className="colophon">
        <span>
          Triagem automática de apoio, não é checagem de fatos: "verificável" quer dizer que a matéria cita fontes
          ou dados que dá para conferir.
        </span>
        <span>NewsVerify · FastAPI, React e OpenRouter</span>
      </footer>
    </div>
  );
}

export default App;
