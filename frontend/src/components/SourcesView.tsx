import { useEffect, useState } from "react";
import { addSources, deleteSource, fetchSources, suggestSources, toggleSource } from "../api";
import type { Source, SourceSuggestion } from "../types";

export function SourcesView() {
  const [sources, setSources] = useState<Source[]>([]);
  const [loadingSources, setLoadingSources] = useState(false);

  const [theme, setTheme] = useState("");
  const [suggestions, setSuggestions] = useState<SourceSuggestion[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [searching, setSearching] = useState(false);
  const [adding, setAdding] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const [attempted, setAttempted] = useState(0);

  async function loadSources() {
    setLoadingSources(true);
    try {
      setSources(await fetchSources());
    } finally {
      setLoadingSources(false);
    }
  }

  useEffect(() => {
    loadSources();
  }, []);

  async function handleSearch() {
    if (!theme.trim()) return;
    setSearching(true);
    setSearchError(null);
    setSuggestions([]);
    setSelected(new Set());
    setSearched(false);
    try {
      const result = await suggestSources(theme.trim());
      setSuggestions(result.validated);
      setSelected(new Set(result.validated.map((s) => s.url)));
      setAttempted(result.attempted);
    } catch (e) {
      setSearchError(e instanceof Error ? e.message : "Falha ao buscar fontes.");
    } finally {
      setSearching(false);
      setSearched(true);
    }
  }

  function toggleSelected(url: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });
  }

  async function handleAddSelected() {
    const chosen = suggestions.filter((s) => selected.has(s.url));
    if (chosen.length === 0) return;
    setAdding(true);
    try {
      await addSources(chosen);
      setSuggestions((prev) => prev.filter((s) => !selected.has(s.url)));
      setSelected(new Set());
      await loadSources();
    } finally {
      setAdding(false);
    }
  }

  async function handleToggle(source: Source) {
    setSources((prev) => prev.map((s) => (s.id === source.id ? { ...s, enabled: !s.enabled } : s)));
    try {
      await toggleSource(source.id, !source.enabled);
    } catch {
      await loadSources(); // desfaz a mudança otimista se a chamada falhar
    }
  }

  async function handleDelete(source: Source) {
    setSources((prev) => prev.filter((s) => s.id !== source.id));
    try {
      await deleteSource(source.id);
    } catch {
      await loadSources();
    }
  }

  const grouped = sources.reduce<Record<string, Source[]>>((acc, s) => {
    (acc[s.theme] ??= []).push(s);
    return acc;
  }, {});
  const enabledCount = sources.filter((s) => s.enabled).length;

  return (
    <div className="sources">
      <section className="sources__agent">
        <h3 className="sources__section-title">Buscar fontes por tema</h3>
        <p className="sources__hint">
          O agente sugere feeds RSS para o tema e só mostra os que confirmou estarem no ar — nada é salvo até você
          escolher.
        </p>
        <div className="sources__search-row">
          <input
            className="sources__input"
            placeholder="ex.: política, IA, games…"
            value={theme}
            onChange={(e) => setTheme(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSearch()}
          />
          <button className="btn btn--primary" onClick={handleSearch} disabled={searching || !theme.trim()}>
            {searching ? "Buscando…" : "Buscar fontes"}
          </button>
        </div>

        {searchError && <p className="masthead__error">{searchError}</p>}

        {searched && !searching && suggestions.length === 0 && !searchError && (
          <p className="sources__hint">
            Nenhum candidato validado para esse tema{attempted > 0 ? ` (${attempted} testados, nenhum estava no ar)` : ""}. Tente um termo diferente.
          </p>
        )}

        {suggestions.length > 0 && (
          <div className="sources__suggestions">
            <p className="sources__hint">
              {suggestions.length} de {attempted} candidatos confirmados no ar — o resto era URL que o modelo chutou
              por padrão de domínio e não existe de verdade; por isso a validação descarta.
            </p>
            {suggestions.map((s) => (
              <label key={s.url} className="suggestion">
                <input type="checkbox" checked={selected.has(s.url)} onChange={() => toggleSelected(s.url)} />
                <span className="suggestion__body">
                  <span className="suggestion__name">{s.name}</span>
                  <span className="suggestion__url">{s.url}</span>
                  <span className="suggestion__preview">último item: “{s.preview}”</span>
                </span>
              </label>
            ))}
            <button className="btn btn--primary" onClick={handleAddSelected} disabled={adding || selected.size === 0}>
              {adding ? "Adicionando…" : `Adicionar selecionadas (${selected.size})`}
            </button>
          </div>
        )}
      </section>

      <section className="sources__saved">
        <h3 className="sources__section-title">
          Fontes salvas {!loadingSources && <span className="sources__count">{enabledCount} habilitadas de {sources.length}</span>}
        </h3>
        <p className="sources__hint">
          Só as fontes habilitadas entram na próxima coleta ao clicar em "Atualizar notícias".
        </p>

        {loadingSources && <p className="feed__empty">Carregando…</p>}

        {Object.entries(grouped).map(([theme, items]) => (
          <div key={theme} className="sources__group">
            <h4 className="sources__group-title">{theme}</h4>
            <ul className="sources__list">
              {items.map((s) => (
                <li key={s.id} className={`source-row ${s.enabled ? "" : "source-row--disabled"}`}>
                  <label className="source-row__toggle">
                    <input type="checkbox" checked={s.enabled} onChange={() => handleToggle(s)} />
                  </label>
                  <span className="source-row__name">{s.name}</span>
                  <span className="source-row__url">{s.url}</span>
                  {s.origin === "agent" && <span className="tag">via agente</span>}
                  <button className="source-row__delete" onClick={() => handleDelete(s)} title="Remover fonte">
                    remover
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  );
}
