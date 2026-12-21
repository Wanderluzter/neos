import os
import sqlite3
from contextlib import contextmanager

# Na Vercel só /tmp aceita escrita, e ele é apagado quando a instância da função
# é reciclada: o banco ali serve para demonstração, não guarda dados de forma
# permanente. Para dados que duram, aponte DATABASE_PATH para outro lugar ou
# troque o SQLite por um banco gerenciado.
_DEFAULT_PATH = "/tmp/news.db" if os.getenv("VERCEL") else "./news.db"
DATABASE_PATH = os.getenv("DATABASE_PATH", _DEFAULT_PATH)

SCHEMA = """
CREATE TABLE IF NOT EXISTS news (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source TEXT NOT NULL,
    author TEXT,
    title TEXT NOT NULL,
    link TEXT NOT NULL UNIQUE,
    published_at TEXT,
    published_date TEXT,                  -- data ISO (YYYY-MM-DD) normalizada, p/ filtro e calendário
    raw_summary TEXT,
    full_text TEXT,
    collected_at TEXT DEFAULT (datetime('now')),

    -- resultado do tratamento/classificação/verificação via LLM (OpenRouter)
    status TEXT DEFAULT 'pending',        -- pending | processed | error
    ai_summary TEXT,
    ai_category TEXT,                     -- tipo/assunto
    ai_verification_label TEXT,           -- verificavel | nao_verificavel | inconclusivo
    ai_confidence REAL,
    ai_notes TEXT,                        -- notas de apoio à análise
    ai_sentiment TEXT,                    -- positivo | negativo | neutro
    ai_intention TEXT,                    -- informar | opinar | persuadir | alertar | promover | entreter | outro
    processed_at TEXT
);

CREATE TABLE IF NOT EXISTS sources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    url TEXT NOT NULL UNIQUE,
    theme TEXT NOT NULL DEFAULT 'geral',
    enabled INTEGER NOT NULL DEFAULT 1,   -- 1 = participa da próxima coleta, 0 = ignorada
    origin TEXT NOT NULL DEFAULT 'seed',  -- seed | agent | manual
    added_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS watches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    term TEXT NOT NULL UNIQUE,
    created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS watch_hits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    watch_id INTEGER NOT NULL REFERENCES watches(id) ON DELETE CASCADE,
    news_id INTEGER NOT NULL REFERENCES news(id) ON DELETE CASCADE,
    matched_at TEXT DEFAULT (datetime('now')),
    read INTEGER NOT NULL DEFAULT 0,
    UNIQUE(watch_id, news_id)
);
"""

# Colunas adicionadas depois da v1 do schema. Aplicadas via ALTER TABLE em bancos
# já existentes, para não exigir apagar dados nem usar uma ferramenta de migração
# (mantendo a filosofia minimalista: evolução simples, sem framework de migração).
_ADDITIONAL_COLUMNS = {
    "author": "TEXT",
    "ai_sentiment": "TEXT",
    "ai_intention": "TEXT",
    "published_date": "TEXT",
}


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")  # necessário p/ ON DELETE CASCADE (watch_hits)
    return conn


def _ensure_columns(conn: sqlite3.Connection) -> None:
    existing = {row["name"] for row in conn.execute("PRAGMA table_info(news)")}
    for column, col_type in _ADDITIONAL_COLUMNS.items():
        if column not in existing:
            conn.execute(f"ALTER TABLE news ADD COLUMN {column} {col_type}")

    # Backfill único: notícias coletadas antes da coluna existir usam a data da
    # coleta como aproximação, só para não sumirem do calendário/filtro de data.
    conn.execute(
        "UPDATE news SET published_date = date(collected_at) WHERE published_date IS NULL"
    )


def init_db() -> None:
    with get_connection() as conn:
        conn.executescript(SCHEMA)
        _ensure_columns(conn)


@contextmanager
def db_cursor():
    conn = get_connection()
    try:
        cur = conn.cursor()
        yield cur
        conn.commit()
    finally:
        conn.close()
