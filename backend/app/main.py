import os
from contextlib import asynccontextmanager

from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI, HTTPException  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from pydantic import BaseModel  # noqa: E402

from .collector import collect_all  # noqa: E402
from .database import db_cursor, init_db  # noqa: E402
from .source_agent import add_sources, suggest_sources  # noqa: E402
from .sources import seed_if_empty  # noqa: E402
from .verifier import process_pending  # noqa: E402
from .watches import create_watch, delete_watch, get_hits, list_watches, mark_read, match_watches  # noqa: E402


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Roda quando o processo (ou a instância da função, na Vercel) sobe.
    init_db()
    seed_if_empty()
    yield


app = FastAPI(title="NewsVerify MVP", lifespan=lifespan)

# Na Vercel o frontend chama a API no mesmo domínio, sem CORS. FRONTEND_ORIGIN
# aceita várias origens separadas por vírgula para quem roda os dois separados.
_origins = [o.strip() for o in os.getenv("FRONTEND_ORIGIN", "http://localhost:5173").split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


class NewsOut(BaseModel):
    id: int
    source: str
    author: str | None
    title: str
    link: str
    published_at: str | None
    published_date: str | None
    status: str
    ai_summary: str | None
    ai_category: str | None
    ai_sentiment: str | None
    ai_intention: str | None
    ai_verification_label: str | None
    ai_confidence: float | None
    ai_notes: str | None
    collected_at: str | None


class RunResult(BaseModel):
    collected: dict
    processed: int
    new_alerts: int


class SourceOut(BaseModel):
    id: int
    name: str
    url: str
    theme: str
    enabled: bool
    origin: str
    added_at: str | None


class SourceToggle(BaseModel):
    enabled: bool


class SuggestRequest(BaseModel):
    theme: str
    limit: int = 8


class SourceSuggestion(BaseModel):
    name: str
    url: str
    theme: str
    preview: str


class AddSourcesRequest(BaseModel):
    sources: list[SourceSuggestion]


class SuggestResponse(BaseModel):
    requested: int
    attempted: int
    validated: list[SourceSuggestion]


class WatchOut(BaseModel):
    id: int
    term: str
    created_at: str | None
    unread_count: int
    total_hits: int


class WatchCreate(BaseModel):
    term: str


class WatchHitOut(NewsOut):
    matched_at: str | None
    read: bool


class CalendarItem(BaseModel):
    id: int
    title: str
    source: str
    ai_category: str | None
    ai_verification_label: str | None
    published_at: str | None


class DigestItem(BaseModel):
    id: int
    title: str
    link: str
    source: str
    ai_summary: str | None
    ai_confidence: float | None
    ai_verification_label: str | None


# Dimensões pelas quais o feed e o dashboard podem ser filtrados. Mantidas em
# um único lugar para reaproveitar entre /api/news, /api/filters e /api/stats
# sem duplicar a lista de colunas em cada endpoint.
FILTERABLE_FIELDS = {
    "source": "source",
    "author": "author",
    "category": "ai_category",
    "sentiment": "ai_sentiment",
    "intention": "ai_intention",
    "verification_label": "ai_verification_label",
    "status": "status",
}


@app.get("/api/news", response_model=list[NewsOut])
def list_news(
    status: str | None = None,
    source: str | None = None,
    author: str | None = None,
    category: str | None = None,
    sentiment: str | None = None,
    intention: str | None = None,
    verification_label: str | None = None,
    date_from: str | None = None,  # YYYY-MM-DD, inclusive
    date_to: str | None = None,  # YYYY-MM-DD, inclusive
    limit: int = 100,
):
    filters = {
        "status": status,
        "source": source,
        "author": author,
        "category": category,
        "sentiment": sentiment,
        "intention": intention,
        "verification_label": verification_label,
    }

    query = "SELECT * FROM news WHERE 1=1"
    params: list = []
    for key, value in filters.items():
        if value:
            query += f" AND {FILTERABLE_FIELDS[key]} = ?"
            params.append(value)
    if date_from:
        query += " AND published_date >= ?"
        params.append(date_from)
    if date_to:
        query += " AND published_date <= ?"
        params.append(date_to)
    query += " ORDER BY collected_at DESC LIMIT ?"
    params.append(limit)

    with db_cursor() as cur:
        cur.execute(query, params)
        rows = [dict(r) for r in cur.fetchall()]
    return rows


@app.get("/api/news/{news_id}", response_model=NewsOut)
def get_news(news_id: int):
    with db_cursor() as cur:
        cur.execute("SELECT * FROM news WHERE id=?", (news_id,))
        row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Notícia não encontrada")
    return dict(row)


@app.post("/api/run", response_model=RunResult)
def run_pipeline():
    """Dispara coleta + classificação (o botão único do MVP: 'Atualizar notícias').
    Coleta apenas das fontes com enabled=1 — a seleção é feita na aba Fontes.
    Ao final, casa os termos monitorados contra o que foi classificado."""
    collected = collect_all()
    processed = process_pending(limit=100)
    new_alerts = match_watches()
    return {"collected": collected, "processed": processed, "new_alerts": new_alerts}


@app.get("/api/sources", response_model=list[SourceOut])
def list_sources():
    with db_cursor() as cur:
        cur.execute("SELECT * FROM sources ORDER BY theme, name")
        return [dict(r) for r in cur.fetchall()]


@app.patch("/api/sources/{source_id}", response_model=SourceOut)
def toggle_source(source_id: int, body: SourceToggle):
    """Liga/desliga uma fonte para a próxima coleta."""
    with db_cursor() as cur:
        cur.execute("UPDATE sources SET enabled=? WHERE id=?", (int(body.enabled), source_id))
        cur.execute("SELECT * FROM sources WHERE id=?", (source_id,))
        row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Fonte não encontrada")
    return dict(row)


@app.delete("/api/sources/{source_id}")
def delete_source(source_id: int):
    with db_cursor() as cur:
        cur.execute("DELETE FROM sources WHERE id=?", (source_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Fonte não encontrada")
    return {"deleted": source_id}


@app.post("/api/sources/suggest", response_model=SuggestResponse)
def suggest(body: SuggestRequest):
    """Agente: pede candidatos de RSS ao LLM para o tema e devolve só os validados
    (feed real, buscado e parseado), junto com quantos foram tentados no total —
    a diferença entre os dois números é esperada: é a alucinação sendo filtrada."""
    try:
        return suggest_sources(body.theme, limit=body.limit)
    except RuntimeError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@app.post("/api/sources/add")
def add(body: AddSourcesRequest):
    """Salva as fontes que o usuário escolheu entre as sugestões do agente."""
    added = add_sources([s.model_dump() for s in body.sources])
    return {"added": added}


@app.get("/api/filters")
def get_filters():
    """Valores distintos de cada dimensão filtrável, para popular os selects do dashboard."""
    result = {}
    with db_cursor() as cur:
        for key, column in FILTERABLE_FIELDS.items():
            cur.execute(f"SELECT DISTINCT {column} AS v FROM news WHERE {column} IS NOT NULL ORDER BY v")
            result[key] = [r["v"] for r in cur.fetchall()]
    return result


@app.get("/api/stats")
def stats():
    """Contagens agregadas por dimensão, usadas nas barras do dashboard de análise."""
    result = {}
    with db_cursor() as cur:
        for key, column in FILTERABLE_FIELDS.items():
            cur.execute(
                f"SELECT {column} AS label, COUNT(*) AS n FROM news WHERE {column} IS NOT NULL "
                f"GROUP BY {column} ORDER BY n DESC"
            )
            result[key] = {r["label"]: r["n"] for r in cur.fetchall()}
        cur.execute("SELECT COUNT(*) AS n FROM news")
        result["total"] = cur.fetchone()["n"]
    return result


@app.get("/api/calendar")
def calendar(start: str, end: str):
    """Notícias entre `start` e `end` (YYYY-MM-DD, inclusive), agrupadas por dia —
    usado pela visão de calendário para preencher a lista resumida de cada bloco."""
    with db_cursor() as cur:
        cur.execute(
            """
            SELECT id, title, source, ai_category, ai_verification_label, published_at, published_date
            FROM news
            WHERE published_date BETWEEN ? AND ?
            ORDER BY published_at DESC
            """,
            (start, end),
        )
        rows = [dict(r) for r in cur.fetchall()]

    by_day: dict[str, list[dict]] = {}
    for row in rows:
        day = row.pop("published_date") or "sem-data"
        by_day.setdefault(day, []).append(row)
    return by_day


@app.get("/api/digest")
def digest(date: str):
    """Resumo do dia agrupado por assunto: pega as notícias já classificadas
    daquele published_date e ordena por confiança de verificação dentro de
    cada categoria — as "mais relevantes" são as que o agente de classificação
    considerou mais checáveis, não um resumo narrativo novo gerado por LLM.
    Mais simples e sem custo extra de chamada; se no futuro fizer sentido um
    parágrafo de resumo por dia/tópico, dá pra somar uma chamada por categoria
    em cima disso, mas isso multiplicaria custo por tema por dia."""
    with db_cursor() as cur:
        cur.execute(
            """
            SELECT id, title, link, source, ai_category, ai_summary, ai_confidence, ai_verification_label
            FROM news
            WHERE published_date = ? AND status = 'processed'
            ORDER BY ai_confidence DESC
            """,
            (date,),
        )
        rows = [dict(r) for r in cur.fetchall()]

    by_category: dict[str, list[dict]] = {}
    for row in rows:
        category = row.pop("ai_category") or "outro"
        by_category.setdefault(category, []).append(row)
    return by_category


@app.get("/api/watches", response_model=list[WatchOut])
def get_watches():
    return list_watches()


@app.post("/api/watches", response_model=WatchOut)
def add_watch(body: WatchCreate):
    if not body.term.strip():
        raise HTTPException(status_code=400, detail="Termo não pode ser vazio")
    watch = create_watch(body.term)
    return {**watch, "unread_count": 0, "total_hits": 0}


@app.delete("/api/watches/{watch_id}")
def remove_watch(watch_id: int):
    if not delete_watch(watch_id):
        raise HTTPException(status_code=404, detail="Termo monitorado não encontrado")
    return {"deleted": watch_id}


@app.get("/api/watches/{watch_id}/hits", response_model=list[WatchHitOut])
def watch_hits(watch_id: int):
    """Notícias que casaram com o termo. Abrir a lista marca os hits como lidos —
    é o que zera o aviso de 'notícia nova' na aba Alertas."""
    hits = get_hits(watch_id)
    mark_read(watch_id)
    return hits
