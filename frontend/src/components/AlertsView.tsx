import { useEffect, useState } from "react";
import { createWatch, deleteWatch, fetchWatchHits, fetchWatches } from "../api";
import type { Watch, WatchHit } from "../types";

export function AlertsView() {
  const [watches, setWatches] = useState<Watch[]>([]);
  const [loading, setLoading] = useState(false);
  const [term, setTerm] = useState("");
  const [creating, setCreating] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [hits, setHits] = useState<WatchHit[]>([]);
  const [hitsLoading, setHitsLoading] = useState(false);

  async function load() {
    setLoading(true);
    try {
      setWatches(await fetchWatches());
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreate() {
    if (!term.trim()) return;
    setCreating(true);
    try {
      await createWatch(term.trim());
      setTerm("");
      await load();
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(id: number) {
    setWatches((prev) => prev.filter((w) => w.id !== id));
    if (expanded === id) setExpanded(null);
    try {
      await deleteWatch(id);
    } catch {
      await load();
    }
  }

  async function handleExpand(watch: Watch) {
    if (expanded === watch.id) {
      setExpanded(null);
      return;
    }
    setExpanded(watch.id);
    setHitsLoading(true);
    try {
      const result = await fetchWatchHits(watch.id); // já marca como lido no backend
      setHits(result);
      setWatches((prev) => prev.map((w) => (w.id === watch.id ? { ...w, unread_count: 0 } : w)));
    } finally {
      setHitsLoading(false);
    }
  }

  return (
    <div className="alerts">
      <section className="sources__agent">
        <h3 className="sources__section-title">Acompanhar um assunto</h3>
        <p className="sources__hint">
          Ex.: "fim da mídia física no PlayStation". Depois de cada "Atualizar notícias", o que casar com o termo
          aparece aqui — o match é por palavra (cobre plural/flexão), não entende sinônimo.
        </p>
        <div className="sources__search-row">
          <input
            className="sources__input"
            placeholder="termo ou assunto para acompanhar…"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleCreate()}
          />
          <button className="btn btn--primary" onClick={handleCreate} disabled={creating || !term.trim()}>
            {creating ? "Adicionando…" : "Acompanhar"}
          </button>
        </div>
      </section>

      {loading && <p className="feed__empty">Carregando…</p>}
      {!loading && watches.length === 0 && (
        <p className="feed__empty">Nenhum termo sendo acompanhado ainda.</p>
      )}

      <ul className="watch-list">
        {watches.map((w) => (
          <li key={w.id} className="watch-row">
            <button className="watch-row__header" onClick={() => handleExpand(w)}>
              <span className="watch-row__term">{w.term}</span>
              <span className="watch-row__meta">
                {w.total_hits} {w.total_hits === 1 ? "notícia" : "notícias"}
                {w.unread_count > 0 && <span className="watch-row__badge">{w.unread_count} nova{w.unread_count > 1 ? "s" : ""}</span>}
              </span>
            </button>
            <button className="source-row__delete watch-row__delete" onClick={() => handleDelete(w.id)}>
              remover
            </button>

            {expanded === w.id && (
              <div className="watch-row__hits">
                {hitsLoading && <p className="feed__empty">Carregando…</p>}
                {!hitsLoading && hits.length === 0 && (
                  <p className="sources__hint">Nenhuma notícia casou com esse termo ainda.</p>
                )}
                {!hitsLoading &&
                  hits.map((h) => (
                    <a key={h.id} href={h.link} target="_blank" rel="noreferrer" className="watch-hit">
                      <span className="watch-hit__title">{h.title}</span>
                      <span className="watch-hit__meta">
                        {h.source}
                        {h.ai_category ? ` · ${h.ai_category}` : ""}
                        {h.ai_verification_label ? ` · ${h.ai_verification_label}` : ""}
                      </span>
                    </a>
                  ))}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
