export type VerificationLabel = "verificavel" | "nao_verificavel" | "inconclusivo";
export type NewsStatus = "pending" | "processed" | "error";
export type Sentiment = "positivo" | "negativo" | "neutro";
export type Intention = "informar" | "opinar" | "persuadir" | "alertar" | "promover" | "entreter" | "outro";

export interface NewsItem {
  id: number;
  source: string;
  author: string | null;
  title: string;
  link: string;
  published_at: string | null;
  published_date: string | null;
  status: NewsStatus;
  ai_summary: string | null;
  ai_category: string | null;
  ai_sentiment: Sentiment | null;
  ai_intention: Intention | null;
  ai_verification_label: VerificationLabel | null;
  ai_confidence: number | null;
  ai_notes: string | null;
  collected_at: string | null;
}

export interface RunResult {
  collected: Record<string, number>;
  processed: number;
  new_alerts: number;
}

export interface Source {
  id: number;
  name: string;
  url: string;
  theme: string;
  enabled: boolean;
  origin: "seed" | "agent" | "manual";
  added_at: string | null;
}

// Sugestão devolvida pelo agente antes de ser salva — mesmo formato que o
// usuário reenvia em /api/sources/add quando escolhe adicionar.
export interface SourceSuggestion {
  name: string;
  url: string;
  theme: string;
  preview: string;
}

// `attempted` costuma ser maior que `validated.length` — o modelo erra URLs
// por padrão de domínio e a validação real descarta essas antes de chegar aqui.
export interface SuggestResult {
  requested: number;
  attempted: number;
  validated: SourceSuggestion[];
}

// Chaves de filtro reconhecidas pelo backend (GET /api/news, /api/filters, /api/stats).
export type FilterKey =
  | "source"
  | "author"
  | "category"
  | "sentiment"
  | "intention"
  | "verification_label"
  | "status";

export type FilterOptions = Record<FilterKey, string[]>;
export type StatsResponse = Record<FilterKey, Record<string, number>> & { total: number };

export const FILTER_LABELS: Record<FilterKey, string> = {
  source: "Fonte",
  author: "Jornalista",
  category: "Assunto",
  sentiment: "Sentimento",
  intention: "Intenção",
  verification_label: "Verificação",
  status: "Status",
};

// ---------- Calendário ----------

export interface CalendarItem {
  id: number;
  title: string;
  source: string;
  ai_category: string | null;
  ai_verification_label: VerificationLabel | null;
  published_at: string | null;
}

// Chave = data YYYY-MM-DD
export type CalendarResponse = Record<string, CalendarItem[]>;

// ---------- Resumo diário (digest) ----------

export interface DigestItem {
  id: number;
  title: string;
  link: string;
  source: string;
  ai_summary: string | null;
  ai_confidence: number | null;
  ai_verification_label: VerificationLabel | null;
}

// Chave = categoria/assunto
export type DigestResponse = Record<string, DigestItem[]>;

// ---------- Watchlist / alertas ----------

export interface Watch {
  id: number;
  term: string;
  created_at: string | null;
  unread_count: number;
  total_hits: number;
}

export interface WatchHit extends NewsItem {
  matched_at: string | null;
  read: boolean;
}
