"""
Coleta diária de notícias a partir de feeds RSS.
Extrai o texto completo da matéria (quando possível) e grava no SQLite,
deixando o registro pronto para a etapa de tratamento/verificação (verifier.py).
"""

import logging
import time
from datetime import datetime, timezone

import feedparser
import httpx
import trafilatura

from .database import db_cursor
from .watches import match_watches

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("collector")

USER_AGENT = "Mozilla/5.0 (compatible; NewsVerifyBot/0.1; +https://example.com/bot)"


def _extract_full_text(url: str) -> str | None:
    """Baixa e extrai o texto principal de uma matéria."""
    try:
        resp = httpx.get(url, headers={"User-Agent": USER_AGENT}, timeout=10, follow_redirects=True)
        resp.raise_for_status()
        text = trafilatura.extract(resp.text)
        return text
    except Exception as exc:  # noqa: BLE001
        logger.warning("Falha ao extrair texto de %s: %s", url, exc)
        return None


def _normalize_published(entry) -> tuple[str, str]:
    """Cada feed formata a data de publicação de um jeito diferente. Usamos o
    `published_parsed` do feedparser (já normalizado por ele) quando disponível
    para gerar (published_at ISO completo, published_date YYYY-MM-DD) — isso é
    o que permite filtrar por data e agrupar por dia no calendário de forma
    confiável. Sem isso, cada fonte teria seu próprio formato de string e dar
    match em "que dia é isso" viraria um parser por fonte."""
    struct = entry.get("published_parsed") or entry.get("updated_parsed")
    if struct:
        dt = datetime.fromtimestamp(time.mktime(struct), tz=timezone.utc)
    else:
        dt = datetime.now(timezone.utc)
    return dt.isoformat(), dt.date().isoformat()


def collect_from_feed(source_name: str, feed_url: str, limit: int = 15) -> int:
    """Coleta itens de um feed RSS. Retorna quantas notícias novas foram inseridas."""
    parsed = feedparser.parse(feed_url)
    inserted = 0

    for entry in parsed.entries[:limit]:
        link = entry.get("link")
        title = entry.get("title")
        if not link or not title:
            continue

        summary = entry.get("summary", "")
        published_at, published_date = _normalize_published(entry)
        # Nem todo feed informa autor; quando ausente, fica NULL e o card do
        # frontend simplesmente omite o campo (sem inventar um valor).
        author = entry.get("author") or entry.get("dc_creator")
        full_text = _extract_full_text(link)

        with db_cursor() as cur:
            try:
                cur.execute(
                    """
                    INSERT INTO news (source, author, title, link, published_at, published_date, raw_summary, full_text)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (source_name, author, title, link, published_at, published_date, summary, full_text),
                )
                inserted += 1
            except Exception:  # noqa: BLE001
                # UNIQUE(link) -> notícia já coletada antes; ignora silenciosamente
                pass

    logger.info("%s: %d notícias novas", source_name, inserted)
    return inserted


def get_enabled_sources() -> list[tuple[str, str]]:
    """Fontes com enabled=1 na tabela `sources` — as que a próxima coleta vai usar.
    A seleção é feita na aba Fontes do frontend, não a cada rodada."""
    with db_cursor() as cur:
        cur.execute("SELECT name, url FROM sources WHERE enabled = 1")
        return [(r["name"], r["url"]) for r in cur.fetchall()]


def collect_all() -> dict:
    """Roda a coleta em todas as fontes habilitadas no momento."""
    results = {}
    for name, url in get_enabled_sources():
        try:
            results[name] = collect_from_feed(name, url)
        except Exception as exc:  # noqa: BLE001
            logger.error("Erro coletando %s: %s", name, exc)
            results[name] = 0
    return results


if __name__ == "__main__":
    from .database import init_db
    from .sources import seed_if_empty

    init_db()
    seed_if_empty()
    print(collect_all())
    print("Alertas:", match_watches())
