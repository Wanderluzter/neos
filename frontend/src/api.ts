import type {
  CalendarResponse,
  DigestResponse,
  FilterKey,
  FilterOptions,
  NewsItem,
  RunResult,
  Source,
  SourceSuggestion,
  StatsResponse,
  SuggestResult,
  Watch,
  WatchHit,
} from "./types";

// Na Vercel o frontend e a API ficam no mesmo domínio (a API em /api), então o
// padrão em produção é usar caminhos relativos. Em `npm run dev` sem .env, o
// padrão continua sendo o backend local na porta 8000.
const API_BASE = import.meta.env.VITE_API_BASE ?? (import.meta.env.DEV ? "http://localhost:8000" : "");

async function handle<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Erro ${res.status}: ${body || res.statusText}`);
  }
  return res.json() as Promise<T>;
}

export type NewsFilters = Partial<Record<FilterKey, string>> & { date_from?: string; date_to?: string };

export function fetchNews(filters: NewsFilters = {}): Promise<NewsItem[]> {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) qs.set(key, value);
  }
  return fetch(`${API_BASE}/api/news?${qs.toString()}`).then((r) => handle<NewsItem[]>(r));
}

export function runPipeline(): Promise<RunResult> {
  return fetch(`${API_BASE}/api/run`, { method: "POST" }).then((r) => handle<RunResult>(r));
}

export function fetchFilterOptions(): Promise<FilterOptions> {
  return fetch(`${API_BASE}/api/filters`).then((r) => handle<FilterOptions>(r));
}

export function fetchStats(): Promise<StatsResponse> {
  return fetch(`${API_BASE}/api/stats`).then((r) => handle<StatsResponse>(r));
}

export function fetchSources(): Promise<Source[]> {
  return fetch(`${API_BASE}/api/sources`).then((r) => handle<Source[]>(r));
}

export function toggleSource(id: number, enabled: boolean): Promise<Source> {
  return fetch(`${API_BASE}/api/sources/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ enabled }),
  }).then((r) => handle<Source>(r));
}

export function deleteSource(id: number): Promise<void> {
  return fetch(`${API_BASE}/api/sources/${id}`, { method: "DELETE" }).then((r) => {
    if (!r.ok) throw new Error(`Erro ${r.status}`);
  });
}

export function suggestSources(theme: string, limit = 8): Promise<SuggestResult> {
  return fetch(`${API_BASE}/api/sources/suggest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ theme, limit }),
  }).then((r) => handle<SuggestResult>(r));
}

export function addSources(sources: SourceSuggestion[]): Promise<{ added: number }> {
  return fetch(`${API_BASE}/api/sources/add`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sources }),
  }).then((r) => handle<{ added: number }>(r));
}

export function fetchCalendar(start: string, end: string): Promise<CalendarResponse> {
  return fetch(`${API_BASE}/api/calendar?start=${start}&end=${end}`).then((r) => handle<CalendarResponse>(r));
}

export function fetchDigest(date: string): Promise<DigestResponse> {
  return fetch(`${API_BASE}/api/digest?date=${date}`).then((r) => handle<DigestResponse>(r));
}

export function fetchWatches(): Promise<Watch[]> {
  return fetch(`${API_BASE}/api/watches`).then((r) => handle<Watch[]>(r));
}

export function createWatch(term: string): Promise<Watch> {
  return fetch(`${API_BASE}/api/watches`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ term }),
  }).then((r) => handle<Watch>(r));
}

export function deleteWatch(id: number): Promise<void> {
  return fetch(`${API_BASE}/api/watches/${id}`, { method: "DELETE" }).then((r) => {
    if (!r.ok) throw new Error(`Erro ${r.status}`);
  });
}

export function fetchWatchHits(id: number): Promise<WatchHit[]> {
  return fetch(`${API_BASE}/api/watches/${id}/hits`).then((r) => handle<WatchHit[]>(r));
}
