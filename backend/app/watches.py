"""
Termos/assuntos que o usuário quer acompanhar (ex.: "fim da mídia física no
PlayStation"). Depois de cada rodada de classificação, `match_watches()` varre
as notícias processadas e casa cada termo contra título + resumo da IA +
categoria + texto completo, por substring (case-insensitive, sem acento).

Por que substring e não um match "semântico" via LLM: casar N termos contra
M notícias com uma chamada de LLM por par custaria N×M chamadas a cada rodada
— caro e lento pra um MVP. Substring é grátis e roda em milissegundos, ao
custo de não pegar paráfrases (ex.: o termo "mídia física" não bate com uma
notícia que só diz "discos" ou "Blu-ray"). Se isso virar um problema real,
dá pra trocar por embeddings (comparação vetorial) sem mudar o resto do
pipeline — mas é mais complexidade do que o MVP pede agora.
"""

import unicodedata

from .database import db_cursor


def _normalize(text: str) -> str:
    text = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode("ascii")
    return text.lower()


def create_watch(term: str) -> dict:
    with db_cursor() as cur:
        cur.execute("INSERT INTO watches (term) VALUES (?)", (term.strip(),))
        cur.execute("SELECT * FROM watches WHERE id = ?", (cur.lastrowid,))
        return dict(cur.fetchone())


def delete_watch(watch_id: int) -> bool:
    with db_cursor() as cur:
        cur.execute("DELETE FROM watches WHERE id = ?", (watch_id,))
        return cur.rowcount > 0


def list_watches() -> list[dict]:
    with db_cursor() as cur:
        cur.execute(
            """
            SELECT w.*, COUNT(CASE WHEN h.read = 0 THEN 1 END) AS unread_count,
                   COUNT(h.id) AS total_hits
            FROM watches w
            LEFT JOIN watch_hits h ON h.watch_id = w.id
            GROUP BY w.id
            ORDER BY w.created_at DESC
            """
        )
        return [dict(r) for r in cur.fetchall()]


def get_hits(watch_id: int) -> list[dict]:
    with db_cursor() as cur:
        cur.execute(
            """
            SELECT n.*, h.matched_at, h.read
            FROM watch_hits h
            JOIN news n ON n.id = h.news_id
            WHERE h.watch_id = ?
            ORDER BY h.matched_at DESC
            """,
            (watch_id,),
        )
        return [dict(r) for r in cur.fetchall()]


def mark_read(watch_id: int) -> None:
    with db_cursor() as cur:
        cur.execute("UPDATE watch_hits SET read = 1 WHERE watch_id = ?", (watch_id,))


def match_watches() -> int:
    """Casa todos os termos monitorados contra notícias já classificadas.

    Em vez de exigir a frase inteira como substring, exige que CADA PALAVRA do
    termo apareça em algum lugar do texto (uma checagem de substring por
    palavra, não a frase completa). Isso é o que faz "mídia física" bater com
    "mídias físicas" — em português o plural normalmente é a palavra + "s", e
    "mídia" já é substring de "mídias" nesse nível de string crua. Continua
    sem entender sinônimo/paráfrase (ver docstring do módulo), mas cobre
    plural/flexão simples de graça.

    Idempotente: usa INSERT OR IGNORE (UNIQUE(watch_id, news_id)), então rodar
    de novo sobre notícias já checadas não duplica hit nem reabre como não lida."""
    with db_cursor() as cur:
        cur.execute("SELECT id, term FROM watches")
        watch_terms = [(r["id"], r["term"]) for r in cur.fetchall()]
        if not watch_terms:
            return 0

        cur.execute(
            "SELECT id, title, ai_summary, ai_category, full_text FROM news WHERE status = 'processed'"
        )
        news_rows = cur.fetchall()

        new_hits = 0
        for watch_id, term in watch_terms:
            words = [w for w in _normalize(term).split() if w]
            if not words:
                continue
            for row in news_rows:
                haystack = _normalize(
                    " ".join(filter(None, [row["title"], row["ai_summary"], row["ai_category"], row["full_text"]]))
                )
                if all(word in haystack for word in words):
                    try:
                        cur.execute(
                            "INSERT INTO watch_hits (watch_id, news_id) VALUES (?, ?)",
                            (watch_id, row["id"]),
                        )
                        new_hits += 1
                    except Exception:  # noqa: BLE001
                        pass  # já casado antes (UNIQUE) — ignora
        return new_hits
